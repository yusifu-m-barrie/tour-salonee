"use client";

import { useState } from "react";
import { ImagePlus, X } from "lucide-react";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_FILE_BYTES = 8 * 1024 * 1024;
const MAX_BATCH_BYTES = 40 * 1024 * 1024;

export default function DashboardPhotoUpload({
  images,
  onChange,
  onUploadingChange,
  label = "Photos",
  max = 50,
  replace = false,
}) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;

    const baseImages = replace ? [] : images;
    if (baseImages.length + files.length > max) {
      setError(`You can add up to ${max} photo${max === 1 ? "" : "s"}.`);
      return;
    }
    if (files.some((file) => !ACCEPTED_TYPES.includes(file.type))) {
      setError("Choose JPEG, PNG, WebP or GIF images. SVG files are not accepted.");
      return;
    }
    if (files.some((file) => file.size > MAX_FILE_BYTES)) {
      setError("Each photo must be smaller than 8 MB.");
      return;
    }
    if (files.reduce((total, file) => total + file.size, 0) > MAX_BATCH_BYTES) {
      setError("Upload up to 40 MB of photos at a time.");
      return;
    }

    setUploading(true);
    onUploadingChange?.(true);
    setError("");
    try {
      const body = new FormData();
      files.forEach((file) => body.append("photos", file));
      const response = await fetch("/api/uploads/images", { method: "POST", body });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not upload the selected photos.");
      onChange([...baseImages, ...result.images]);
    } catch (uploadError) {
      setError(uploadError.message || "Could not upload the selected photos.");
    } finally {
      setUploading(false);
      onUploadingChange?.(false);
    }
  }

  function remove(index) {
    onChange(images.filter((_, imageIndex) => imageIndex !== index));
    setError("");
  }

  return (
    <div className="tms-photo-field">
      <div className="tms-photo-field-heading"><strong>{label}</strong><span>{images.length}/{max} selected</span></div>
      <label className="tms-photo-picker">
        <ImagePlus size={19} />
        <span>{uploading ? "Uploading photos…" : images.length ? "Add photos from your device" : "Choose photos from your device"}</span>
        <small>JPEG, PNG, WebP or GIF · up to 8 MB each</small>
        <input accept="image/jpeg,image/png,image/webp,image/gif" disabled={uploading || (!replace && images.length >= max)} multiple={!replace} onChange={upload} type="file" />
      </label>
      {error && <p className="tms-photo-error" role="alert">{error}</p>}
      {images.length > 0 && <div className="tms-photo-grid">{images.map((image, index) => (
        <div className="tms-photo-preview" key={`${image.url}-${index}`}>
          <img alt={image.alt || `${label} ${index + 1}`} src={image.url} />
          <button aria-label={`Remove ${label.toLowerCase()} ${index + 1}`} onClick={() => remove(index)} type="button"><X size={14} /></button>
        </div>
      ))}</div>}
      {!images.length && <small className="tms-photo-hint">{max === 1 ? "One cover photo is optional." : "Photos are optional. Add up to 50 images."}</small>}
    </div>
  );
}
