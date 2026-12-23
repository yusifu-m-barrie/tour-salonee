import { NextResponse } from "next/server";
import { getAdminFromRequest } from "../../../../../../lib/admin-auth";
import { describePaymentNumberChange, PAYMENT_NUMBER_ACTION } from "../../../../../../lib/payment-number-history";
import { connectToPostgres, isPostgresConfigured } from "../../../../../../lib/postgres";
import { isUuid } from "../../../../../../lib/tms-data";

/** The latest changes to the numbers travellers pay to at one property. */
export async function GET(request, { params }) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Admin database is not configured." }, { status: 503 });
  try {
    if (!(await getAdminFromRequest(request))) return NextResponse.json({ error: "Sign in to view this history." }, { status: 401 });
    const { id } = await params;
    if (!isUuid(id)) return NextResponse.json({ error: "Property was not found." }, { status: 404 });
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT audit_logs.id, audit_logs.details, audit_logs.created_at, users.name AS actor_name
       FROM audit_logs LEFT JOIN users ON users.id = audit_logs.actor_id
       WHERE audit_logs.entity_id = $1 AND audit_logs.action = $2
       ORDER BY audit_logs.created_at DESC LIMIT 10`,
      [id, PAYMENT_NUMBER_ACTION],
    );
    return NextResponse.json({
      changes: rows.map((row) => ({
        id: String(row.id),
        text: row.details.changes.map(describePaymentNumberChange).join("; "),
        actorName: row.actor_name || "A removed account",
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    console.error("Payment number history failed:", error.name);
    return NextResponse.json({ error: "Could not load the payment number history." }, { status: 503 });
  }
}
