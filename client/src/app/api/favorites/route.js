import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../lib/admin-auth";
import { connectToPostgres, isPostgresConfigured } from "../../../lib/postgres";
import { isUuid } from "../../../lib/tms-data";
import { USER_ROLES } from "../../../lib/access-control";

export async function GET(request) {
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Favorites are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || user.role !== USER_ROLES.tourist) {
      return NextResponse.json({ error: "Sign in with a tourist account to view favorites." }, { status: 403 });
    }
    const pool = await connectToPostgres();
    const { rows } = await pool.query(
      `SELECT favorites.id, favorites.destination_id, favorites.package_id,
              destinations.name AS destination_name, destinations.slug AS destination_slug,
              packages.title AS package_title, packages.slug AS package_slug
       FROM tourist_favorites AS favorites
       LEFT JOIN destinations ON destinations.id = favorites.destination_id
       LEFT JOIN tour_packages AS packages ON packages.id = favorites.package_id
       WHERE favorites.tourist_id = $1
       ORDER BY favorites.created_at DESC`,
      [user.id],
    );
    return NextResponse.json({
      favorites: rows.map((row) => ({
        id: String(row.id),
        destinationId: row.destination_id ? String(row.destination_id) : null,
        packageId: row.package_id ? String(row.package_id) : null,
        destinationName: row.destination_name,
        destinationSlug: row.destination_slug,
        packageTitle: row.package_title,
        packageSlug: row.package_slug,
      })),
    });
  } catch (error) {
    console.error("Favorite list failed:", error.name);
    return NextResponse.json({ error: "Could not load favorites." }, { status: 503 });
  }
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Favorites are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || user.role !== USER_ROLES.tourist) {
      return NextResponse.json({ error: "Sign in with a tourist account to save favorites." }, { status: 403 });
    }
    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Choose a destination or tour package." }, { status: 400 });
    }
    const targetType = body?.targetType;
    const targetId = typeof body?.targetId === "string" ? body.targetId : "";
    if (!["destination", "package"].includes(targetType) || !isUuid(targetId)) {
      return NextResponse.json({ error: "Choose a valid destination or tour package." }, { status: 400 });
    }

    const pool = await connectToPostgres();
    const table = targetType === "destination" ? "destinations" : "tour_packages";
    const statusFilter = targetType === "destination"
      ? "status = 'published'"
      : "status = 'published' AND EXISTS (SELECT 1 FROM destinations WHERE destinations.id = tour_packages.destination_id AND destinations.status = 'published')";
    const { rows: targetRows } = await pool.query(
      `SELECT id FROM ${table} WHERE id = $1 AND ${statusFilter} LIMIT 1`,
      [targetId],
    );
    if (!targetRows.length) return NextResponse.json({ error: "That item is not available to save." }, { status: 404 });

    const column = targetType === "destination" ? "destination_id" : "package_id";
    const { rows } = await pool.query(
      `INSERT INTO tourist_favorites (id, tourist_id, ${column})
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING
       RETURNING id`,
      [randomUUID(), user.id, targetId],
    );
    return NextResponse.json({ saved: true, favoriteId: rows[0] ? String(rows[0].id) : null }, { status: 201 });
  } catch (error) {
    console.error("Favorite creation failed:", error.name);
    return NextResponse.json({ error: "Could not save this favorite." }, { status: 503 });
  }
}

export async function DELETE(request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  if (!isPostgresConfigured()) return NextResponse.json({ error: "Favorites are unavailable." }, { status: 503 });
  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active" || user.role !== USER_ROLES.tourist) {
      return NextResponse.json({ error: "Sign in with a tourist account to update favorites." }, { status: 403 });
    }
    const url = new URL(request.url);
    const targetType = url.searchParams.get("targetType");
    const targetId = url.searchParams.get("targetId");
    if (!["destination", "package"].includes(targetType) || !isUuid(targetId)) {
      return NextResponse.json({ error: "Choose a valid destination or tour package." }, { status: 400 });
    }
    const pool = await connectToPostgres();
    const column = targetType === "destination" ? "destination_id" : "package_id";
    const { rowCount } = await pool.query(
      `DELETE FROM tourist_favorites WHERE tourist_id = $1 AND ${column} = $2`,
      [user.id, targetId],
    );
    return NextResponse.json({ removed: rowCount > 0 });
  } catch (error) {
    console.error("Favorite removal failed:", error.name);
    return NextResponse.json({ error: "Could not remove this favorite." }, { status: 503 });
  }
}
