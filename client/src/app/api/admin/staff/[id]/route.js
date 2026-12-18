import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ROLE_LABELS, STAFF_MANAGEMENT_ROLES, USER_ROLES } from "../../../../../lib/access-control";
import { getAdminFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isUuid } from "../../../../../lib/tms-data";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";

export async function PATCH(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage staff." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage staff." }, { status: 403 });

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Provide valid staff details." }, { status: 400 });
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const role = typeof body?.role === "string" ? body.role : "";
    if (name.length < 2 || name.length > 80) return NextResponse.json({ error: "Name must be 2–80 characters." }, { status: 400 });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    if (!STAFF_MANAGEMENT_ROLES.includes(role)) return NextResponse.json({ error: "Choose an eligible staff role." }, { status: 400 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows: targets } = await client.query(
        `SELECT users.id, users.role AS previous_role, users.status
         FROM users
         WHERE users.id = $1 AND users.role <> $2 AND users.role <> $3
         FOR UPDATE OF users`,
        [id, USER_ROLES.tourist, USER_ROLES.superAdmin],
      );
      if (!targets.length || id === admin.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This staff account cannot be edited." }, { status: 404 });
      }

      const { rows } = await client.query(
        `UPDATE users SET name = $2, email = $3, role = $4, updated_at = NOW()
         WHERE id = $1
         RETURNING id, name, email, role, status, created_at`,
        [id, name, email, role],
      );
      const changedRole = targets[0].previous_role !== role;
      if (changedRole) await client.query("DELETE FROM user_sessions WHERE user_id = $1", [id]);
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'staff.updated', 'user', $3, $4::jsonb)`,
        [randomUUID(), admin.id, id, JSON.stringify({ previousRole: targets[0].previous_role, role, email })],
      );
      await client.query("COMMIT");
      const staff = rows[0];
      return NextResponse.json({
        staff: {
          id: String(staff.id),
          name: staff.name,
          email: staff.email,
          role: staff.role,
          roleLabel: ROLE_LABELS[staff.role] || staff.role,
          status: staff.status,
          createdAt: staff.created_at,
        },
        signedOut: changedRole,
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    if (error?.code === "23505") return NextResponse.json({ error: "Another account already uses that email address." }, { status: 409 });
    console.error("Staff account update failed:", error.name);
    return NextResponse.json({ error: "Could not update this staff account." }, { status: 503 });
  }
}

export async function DELETE(request, { params }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Choose a valid staff account." }, { status: 400 });

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to manage staff." }, { status: 401 });
    if (!admin.isOwner) return NextResponse.json({ error: "Only the owner can manage staff." }, { status: 403 });

    const pool = await connectToPostgres();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT users.id, users.name, users.status
         FROM users
         WHERE users.id = $1 AND users.role <> $2 AND users.role <> $3
         FOR UPDATE OF users`,
        [id, USER_ROLES.tourist, USER_ROLES.superAdmin],
      );
      if (!rows.length || id === admin.id) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This staff account cannot be deactivated." }, { status: 404 });
      }
      await client.query("UPDATE users SET status = 'suspended', updated_at = NOW() WHERE id = $1", [id]);
      await client.query("DELETE FROM user_sessions WHERE user_id = $1", [id]);
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, 'staff.deactivated', 'user', $3, $4::jsonb)`,
        [randomUUID(), admin.id, id, JSON.stringify({ name: rows[0].name })],
      );
      await client.query("COMMIT");
      return NextResponse.json({ staff: { id: String(id), status: "suspended" } });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error("Staff account deactivation failed:", error.name);
    return NextResponse.json({ error: "Could not deactivate this staff account." }, { status: 503 });
  }
}
