import { NextResponse } from "next/server";
import { getUserFromRequest } from "../../../../../../lib/admin-auth";
import { canDecideReservation } from "../../../../../../lib/access-control";
import { connectToPostgres, isPostgresConfigured } from "../../../../../../lib/postgres";
import { isUuid } from "../../../../../../lib/tms-data";

/** The proof of payment, for the traveller who sent it and the staff who can check it. */
export async function GET(request, { params }) {
  const notFound = () => new NextResponse("Not found", { status: 404 });
  if (!isPostgresConfigured()) return notFound();
  try {
    const user = await getUserFromRequest(request);
    const { id } = await params;
    if (!user || user.status !== "active" || !isUuid(id)) return notFound();

    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT reservations.tourist_id, reservations.reservation_type, properties.manager_id
       FROM travel_reservations AS reservations
       INNER JOIN properties ON properties.id = reservations.property_id
       WHERE reservations.id = $1`,
      [id],
    );
    const stay = rows[0];
    if (!stay || (stay.tourist_id !== user.id
      && !canDecideReservation(user, { type: stay.reservation_type, managerId: stay.manager_id }))) return notFound();

    const proof = (await pool.query("SELECT mime_type, image FROM payment_proofs WHERE reservation_id = $1", [id])).rows[0];
    if (!proof) return notFound();
    return new NextResponse(proof.image, {
      headers: {
        "Content-Type": proof.mime_type,
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Payment proof read failed:", error.name);
    return new NextResponse("Could not load the proof of payment", { status: 503 });
  }
}
