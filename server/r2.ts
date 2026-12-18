// Step 7e: the private Cloudflare R2 bucket for client photos and videos (Seann approved Dec 18).
// Railway variables (Seann sets them; never in code or chat): R2_ACCOUNT_ID, R2_PHOTOS_BUCKET,
// R2_PHOTOS_ACCESS_KEY_ID, R2_PHOTOS_SECRET_ACCESS_KEY. The key is limited to this one bucket.
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Readable } from "node:stream";

interface PhotoStore { client: S3Client; bucket: string }
let cached: PhotoStore | null | undefined;

/** The bucket connection, or null while the four variables aren't all set. */
export function photoStore(): PhotoStore | null {
  if (cached !== undefined) return cached;
  const account = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = process.env.R2_PHOTOS_BUCKET?.trim();
  const keyId = process.env.R2_PHOTOS_ACCESS_KEY_ID?.trim();
  const secret = process.env.R2_PHOTOS_SECRET_ACCESS_KEY?.trim();
  cached = account && bucket && keyId && secret
    ? { bucket, client: new S3Client({ region: "auto", endpoint: `https://${account}.r2.cloudflarestorage.com`, credentials: { accessKeyId: keyId, secretAccessKey: secret } }) }
    : null;
  return cached;
}

export function photoStoreMissing(): string[] {
  return ["R2_ACCOUNT_ID", "R2_PHOTOS_BUCKET", "R2_PHOTOS_ACCESS_KEY_ID", "R2_PHOTOS_SECRET_ACCESS_KEY"].filter(n => !process.env[n]?.trim());
}

function need(): PhotoStore {
  const s = photoStore();
  if (!s) throw new Error("Photo storage isn't connected yet.");
  return s;
}

export async function putBuffer(key: string, body: Buffer, contentType: string): Promise<void> {
  const s = need();
  await s.client.send(new PutObjectCommand({ Bucket: s.bucket, Key: key, Body: body, ContentType: contentType }));
}

/** Streams a large file (videos) straight into the bucket in parts. */
export async function putStream(key: string, body: Readable, contentType: string): Promise<void> {
  const s = need();
  await new Upload({ client: s.client, params: { Bucket: s.bucket, Key: key, Body: body, ContentType: contentType }, queueSize: 2, partSize: 8 * 1024 * 1024 }).done();
}

export async function deleteKey(key: string | null | undefined): Promise<void> {
  if (!key) return;
  const s = need();
  await s.client.send(new DeleteObjectCommand({ Bucket: s.bucket, Key: key }));
}

/** A private link that works for a few minutes (signed-in users only ever get these). */
export async function viewUrl(key: string, seconds = 600, downloadName?: string): Promise<string> {
  const s = need();
  return getSignedUrl(s.client, new GetObjectCommand({
    Bucket: s.bucket, Key: key,
    ...(downloadName ? { ResponseContentDisposition: `attachment; filename="${downloadName.replace(/["\\\r\n]/g, "")}"` } : {}),
  }), { expiresIn: seconds });
}
