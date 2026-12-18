import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../../lib/postgres";
import { PROVIDER_APPLICATION_ROLES, ROLE_LABELS } from "../../../../lib/access-control";

export async function GET(request) {
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Account access is unavailable until PostgreSQL is configured." }, { status: 503 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user) return NextResponse.json({ error: "Sign in to view your account." }, { status: 401 });
    if (!PROVIDER_APPLICATION_ROLES.includes(user.role)) {
      return NextResponse.json({ application: null });
    }

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT status, organization_name, phone, application_note, review_note, created_at, reviewed_at
       FROM provider_applications
       WHERE user_id = $1
       LIMIT 1`,
      [user.id],
    );
    const application = rows[0];
    if (!application) return NextResponse.json({ application: null });

    return NextResponse.json({
      application: {
        status: application.status,
        roleLabel: ROLE_LABELS[user.role] || user.role,
        organizationName: application.organization_name,
        phone: application.phone,
        applicationNote: application.application_note,
        reviewNote: application.review_note,
        createdAt: application.created_at,
        reviewedAt: application.reviewed_at,
      },
    });
  } catch (error) {
    console.error("Provider application status lookup failed:", error.name);
    return NextResponse.json({ error: "Could not load your provider application." }, { status: 503 });
  }
}
