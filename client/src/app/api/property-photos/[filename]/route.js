import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getPropertyUploadDirectory } from "../../../../lib/property-images";

export const runtime = "nodejs";

const filenamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;
const mimeTypes = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function GET(_request, { params }) {
  const { filename } = await params;
  const match = filenamePattern.exec(filename);
  if (!match) return new NextResponse("Not found", { status: 404 });

  try {
    const filePath = path.join(getPropertyUploadDirectory(), filename);
    const image = await readFile(filePath);
    return new NextResponse(image, {
      headers: {
        "Content-Type": mimeTypes[match[1].toLowerCase()],
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    if (error?.code === "ENOENT") return new NextResponse("Not found", { status: 404 });
    console.error("Property photo read failed:", error.name);
    return new NextResponse("Could not load property photo", { status: 500 });
  }
}
