import { NextResponse } from "next/server";
import { connectToPostgres, isPostgresConfigured } from "../../../../../lib/postgres";
import { getHeldRooms, getPublicStayBySlug } from "../../../../../lib/property-data";
import { roomsLeft } from "../../../../../lib/rooms";
import { nightsBetween } from "../../../../../lib/travel-reservations";

/** Public: how many rooms are free for the dates. It says nothing about who booked. */
export async function GET(request, { params }) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Availability is not connected." }, { status: 503 });
  const search = new URL(request.url).searchParams;
  const checkIn = search.get("checkIn") || "";
  const checkOut = search.get("checkOut") || "";
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 90) return NextResponse.json({ error: "Choose a stay of 1 to 90 nights." }, { status: 400 });

  try {
    const { slug } = await params;
    const stay = await getPublicStayBySlug(slug);
    if (!stay) return NextResponse.json({ error: "This property was not found." }, { status: 404 });
    const held = await getHeldRooms(await connectToPostgres(), stay.adminId, checkIn, checkOut);
    return NextResponse.json(roomsLeft(stay, held, checkIn, checkOut));
  } catch (error) {
    console.error("Availability lookup failed:", error.name);
    return NextResponse.json({ error: "Could not check availability." }, { status: 503 });
  }
}
