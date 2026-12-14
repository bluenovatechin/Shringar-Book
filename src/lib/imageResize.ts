/**
 * Shrink a phone photo in the browser before upload: longest side 1600 px,
 * WebP (or JPEG where WebP isn't supported), quality lowered step by step
 * until it is under the target size. Typical result: 150–400 KB.
 */
export async function shrinkPhoto(file: File, { maxSide = 1600, targetBytes = 900 * 1024 } = {}): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose a photo");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("This photo format can't be read here. Try a JPG or PNG.");
  }
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not process the photo");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const encode = (type: string, q: number) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, q));
  let type = "image/webp";
  let blob = await encode(type, 0.82);
  if (!blob || blob.type !== "image/webp") { type = "image/jpeg"; blob = await encode(type, 0.82); }
  for (const q of [0.72, 0.62, 0.5]) {
    if (blob && blob.size <= targetBytes) break;
    blob = await encode(type, q);
  }
  if (!blob) throw new Error("Could not process the photo");
  return blob;
}
