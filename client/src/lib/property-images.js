import path from "node:path";

/** Reads the image type from the file itself, since a file name or type can be wrong. */
export function imageFormat(buffer) {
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

export function getPropertyUploadDirectory() {
  return process.env.PROPERTY_UPLOAD_DIRECTORY
    ? path.resolve(process.env.PROPERTY_UPLOAD_DIRECTORY)
    : path.join(process.cwd(), "public", "uploads", "properties");
}
