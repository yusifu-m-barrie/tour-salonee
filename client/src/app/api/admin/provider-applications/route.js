import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { ROLE_LABELS } from "../../../../lib/access-control";
import { getAdminFromRequest, isSameOriginRequest } from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  try {
    const admin = await getAdminFromRequest(request);
    if (!admin) return NextResponse.json({ error: "Sign in to review provider applications." }, { status: 401 });

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT applications.id, applications.role, applications.organization_name,
              applications.phone, applications.application_note, applications.created_at,
              users.name, users.email
       FROM provider_applications AS applications
       INNER JOIN users ON users.id = applications.user_id
       WHERE applications.status = 'pending'
       ORDER BY applications.created_at ASC
       LIMIT 100`,
    );

    return NextResponse.json({
      applications: rows.map((application) => ({
        id: String(application.id),
        role: application.role,
        roleLabel: ROLE_LABELS[application.role] || application.role,
        organizationName: application.organization_name,
        phone: application.phone,
        applicationNote: application.application_note,
        createdAt: application.created_at,
        name: application.name,
        email: application.email,
      })),
    });
  } catch (error) {
    console.error("Provider application list failed:", error.name);
    return NextResponse.json({ error: "Could not load provider applications." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  }

  let admin;
  try {
    admin = await getAdminFromRequest(request);
  } catch (error) {
    console.error("Provider application reviewer lookup failed:", error.name);
    return NextResponse.json({ error: "Could not verify administrator access." }, { status: 503 });
  }
  if (!admin) return NextResponse.json({ error: "Sign in to review provider applications." }, { status: 401 });

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Provide an application decision." }, { status: 400 });
  }

  const applicationId = typeof body?.applicationId === "string" ? body.applicationId : "";
  const decision = typeof body?.decision === "string" ? body.decision : "";
  const reviewNote = typeof body?.reviewNote === "string" ? body.reviewNote.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(applicationId)) {
    return NextResponse.json({ error: "Select a valid provider application." }, { status: 400 });
  }
  if (decision !== "approved" && decision !== "rejected") {
    return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });
  }
  if (reviewNote.length > 1000) {
    return NextResponse.json({ error: "The review note must be 1,000 characters or fewer." }, { status: 400 });
  }

  try {
    const pool = await connectToPostgres();
    const client = await pool.connect();
    let reviewed;

    try {
      await client.query("BEGIN");
      const { rows } = await client.query(
        `SELECT applications.id, applications.user_id, applications.role, applications.status
         FROM provider_applications AS applications
         WHERE applications.id = $1
         FOR UPDATE`,
        [applicationId],
      );
      const application = rows[0];
      if (!application || application.status !== "pending") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "This application has already been reviewed or no longer exists." }, { status: 409 });
      }

      const nextUserStatus = decision === "approved" ? "active" : "rejected";
      await client.query(
        `UPDATE provider_applications
         SET status = $2, reviewed_by = $3, reviewed_at = NOW(), review_note = $4, updated_at = NOW()
         WHERE id = $1`,
        [application.id, decision, admin.id, reviewNote],
      );
      await client.query(
        "UPDATE users SET status = $2, updated_at = NOW() WHERE id = $1",
        [application.user_id, nextUserStatus],
      );
      await client.query(
        `INSERT INTO audit_logs (id, actor_id, action, entity_type, entity_id, details)
         VALUES ($1, $2, $3, 'provider_application', $4, $5::jsonb)`,
        [
          randomUUID(),
          admin.id,
          `provider_application.${decision}`,
          application.id,
          JSON.stringify({ userId: application.user_id, role: application.role, reviewNote }),
        ],
      );
      await client.query("COMMIT");
      reviewed = { id: String(application.id), decision, status: nextUserStatus };
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    return NextResponse.json({ application: reviewed });
  } catch (error) {
    console.error("Provider application review failed:", error.name);
    return NextResponse.json({ error: "Could not save the application decision." }, { status: 503 });
  }
}
