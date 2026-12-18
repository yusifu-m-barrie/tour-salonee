import path from "node:path";

export function getPropertyUploadDirectory() {
  return process.env.PROPERTY_UPLOAD_DIRECTORY
    ? path.resolve(process.env.PROPERTY_UPLOAD_DIRECTORY)
    : path.join(process.cwd(), "public", "uploads", "properties");
}
