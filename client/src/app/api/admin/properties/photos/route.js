import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { getUserFromRequest, isSameOriginRequest } from "../../../../../lib/admin-auth";
import { isPostgresConfigured } from "../../../../../lib/postgres";
import { getPropertyUploadDirectory } from "../../../../../lib/property-images";

export const runtime = "nodejs";

const MAX_PHOTOS = 50;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const MAX_TOTAL_BYTES = 40 * 1024 * 1024;

function imageFormat(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { extension: "png", mimeType: "image/png" };
  }
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) {
    return { extension: "jpg", mimeType: "image/jpeg" };
  }
  if (buffer.length >= 12
    && buffer.toString("ascii", 0, 4) === "RIFF"
    && buffer.toString("ascii", 8, 12) === "WEBP") {
    return { extension: "webp", mimeType: "image/webp" };
  }
  if (buffer.length >= 6 && ["GIF87a", "GIF89a"].includes(buffer.toString("ascii", 0, 6))) {
    return { extension: "gif", mimeType: "image/gif" };
  }
  return null;
}

export async function POST(request) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Request origin was not accepted." }, { status: 403 });
  }
  if (!isPostgresConfigured()) {
    return NextResponse.json({ error: "Image uploads require the application database." }, { status: 503 });
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (!Number.isSafeInteger(contentLength) || contentLength <= 0) {
    return NextResponse.json({ error: "The image upload request must include its content length." }, { status: 411 });
  }
  if (contentLength > MAX_TOTAL_BYTES + 1024 * 1024) {
    return NextResponse.json({ error: "The selected images exceed the 40 MB upload limit." }, { status: 413 });
  }

  try {
    const user = await getUserFromRequest(request);
    if (!user || user.status !== "active") {
      return NextResponse.json({ error: "Sign in to upload photos." }, { status: 401 });
    }

    let formData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json({ error: "Choose valid image files to upload." }, { status: 400 });
    }

    const files = formData.getAll("photos").filter((entry) => typeof entry?.arrayBuffer === "function");
    if (!files.length || files.length > MAX_PHOTOS) {
      return NextResponse.json({ error: "Select between 1 and 50 photos." }, { status: 400 });
    }

    const preparedFiles = [];
    let totalBytes = 0;
    for (const file of files) {
      if (!file.size || file.size > MAX_PHOTO_BYTES) {
        return NextResponse.json({ error: "Each photo must be smaller than 8 MB." }, { status: 413 });
      }
      totalBytes += file.size;
      if (totalBytes > MAX_TOTAL_BYTES) {
        return NextResponse.json({ error: "The selected images exceed the 40 MB upload limit." }, { status: 413 });
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      const format = imageFormat(buffer);
      if (!format) {
        return NextResponse.json({ error: "Photos must be valid JPEG, PNG, WebP or GIF images. SVG files are not accepted." }, { status: 415 });
      }
      preparedFiles.push({
        filename: `${randomUUID()}.${format.extension}`,
        buffer,
        mimeType: format.mimeType,
      });
    }

    const uploadDirectory = getPropertyUploadDirectory();
    await mkdir(uploadDirectory, { recursive: true });
    const writtenPaths = [];
    try {
      for (const file of preparedFiles) {
        const filePath = path.join(uploadDirectory, file.filename);
        await writeFile(filePath, file.buffer, { flag: "wx" });
        writtenPaths.push(filePath);
      }
    } catch (error) {
      await Promise.all(writtenPaths.map((filePath) => rm(filePath, { force: true })));
      throw error;
    }

    return NextResponse.json({
      images: preparedFiles.map((file) => ({
        url: `/api/property-photos/${file.filename}`,
        alt: "",
        mimeType: file.mimeType,
      })),
    }, { status: 201 });
  } catch (error) {
    console.error("Property photo upload failed:", error.name);
    return NextResponse.json({ error: "Could not upload the selected photos." }, { status: 503 });
  }
}
