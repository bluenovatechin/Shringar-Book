// File storage — S3 integration reserved for future release.
// Upload endpoint returns a placeholder URL until object storage is configured.

export async function uploadObject(
  _bucket: string,
  key: string,
  _body: Buffer | Uint8Array | string,
  _contentType = "application/octet-stream"
): Promise<{ key: string }> {
  // TODO: integrate S3-compatible storage (AWS S3, Cloudflare R2, etc.)
  return { key };
}
