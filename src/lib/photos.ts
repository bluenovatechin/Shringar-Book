/** Profile photos: limits and file checks shared by the API and the tests. */
export const MAX_PHOTOS = 4;
export const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // 3 MB after the browser has shrunk it

export const photoUrl = (id: string) => `/api/photos/${id}`;

/** Look at the file's first bytes (not its name) to tell what it really is. */
export function sniffImageType(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // RIFF
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50   // WEBP
  ) return "image/webp";
  return null;
}
