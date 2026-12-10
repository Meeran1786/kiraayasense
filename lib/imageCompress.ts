"use client";

/** Longest side of a compressed proof image: bills and UPI screenshots stay readable. */
const MAX_SIDE = 1600;
const QUALITY = 0.82;
/** Smaller JPEG/PNG files are sent as they are. */
const SKIP_BELOW_BYTES = 400 * 1024;

/**
 * Shrinks a phone photo or screenshot before upload: at most 1600 px on the
 * longest side, re-encoded as JPEG. A 6 MB camera photo becomes ~300 KB, so
 * uploads on mobile data take seconds, not minutes. PDFs pass through. Any
 * other image type the browser can open (WebP, HEIC on iPhone) is converted
 * to JPEG, which the server accepts.
 */
export async function compressImage(file: File): Promise<File> {
  if (file.type === "application/pdf") return file;
  if (!file.type.startsWith("image/")) return file;
  const passThrough = (file.type === "image/jpeg" || file.type === "image/png") && file.size < SKIP_BELOW_BYTES;
  if (passThrough) return file;

  let bitmap: ImageBitmap | HTMLImageElement;
  try {
    bitmap = "createImageBitmap" in window ? await createImageBitmap(file) : await loadImage(file);
  } catch {
    // The browser can't decode it (rare formats): send the original and let the server decide.
    return file;
  }
  const w = "naturalWidth" in bitmap ? bitmap.naturalWidth : bitmap.width;
  const h = "naturalHeight" in bitmap ? bitmap.naturalHeight : bitmap.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.fillStyle = "#fff"; // transparent PNG areas become white, not black
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if ("close" in bitmap) bitmap.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
  if (!blob || (blob.size >= file.size && (file.type === "image/jpeg" || file.type === "image/png"))) return file;
  const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
  return new File([blob], name, { type: "image/jpeg", lastModified: Date.now() });
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}
