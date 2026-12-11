import { S3Client, PutObjectCommand, ListBucketsCommand } from "@aws-sdk/client-s3";

export function getS3Client() {
  return new S3Client({
    region: process.env.AWS_REGION || "us-east-1",
    endpoint: process.env.AWS_ENDPOINT_URL_S3,
    credentials: {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || "",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "",
    },
    forcePathStyle: true,
  });
}

export async function listStorageBuckets() {
  const client = getS3Client();
  const res = await client.send(new ListBucketsCommand({}));
  return res.Buckets || [];
}

export async function uploadObject(
  bucket: string,
  key: string,
  body: Buffer | Uint8Array | string,
  contentType = "application/octet-stream"
) {
  const client = getS3Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
  return { bucket, key };
}
