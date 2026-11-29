import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { AppError } from "../../errors";

export interface StorageProvider {
  /** Store bytes under a generated key; returns the public URL. */
  put(prefix: string, data: Buffer, ext: string, contentType: string): Promise<{ key: string; url: string }>;
  delete(key: string): Promise<void>;
}

export const UPLOAD_DIR = () => process.env.UPLOAD_DIR ?? path.join(process.cwd(), ".uploads");

/** Dev / single-server adapter. Files are served by /uploads/[...path]. Not suitable for multi-instance or ephemeral disks. */
export class LocalDiskStorage implements StorageProvider {
  constructor(private dir = UPLOAD_DIR()) {}
  async put(prefix: string, data: Buffer, ext: string) {
    const key = `${prefix}/${randomBytes(16).toString("hex")}.${ext}`;
    const file = path.join(this.dir, key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
    return { key, url: `/uploads/${key}` };
  }
  async delete(key: string) {
    const file = path.resolve(this.dir, key);
    if (!file.startsWith(path.resolve(this.dir) + path.sep)) return;
    await unlink(file).catch(() => undefined);
  }
}

/** S3-compatible adapter (AWS S3, Cloudflare R2, MinIO, …). Unit-tested with a fake client only; not yet verified against a live bucket. */
export class S3Storage implements StorageProvider {
  constructor(private client: S3Client, private bucket: string, private publicBaseUrl: string) {}
  async put(prefix: string, data: Buffer, ext: string, contentType: string) {
    const key = `${prefix}/${randomBytes(16).toString("hex")}.${ext}`;
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: data, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable" }));
    return { key, url: `${this.publicBaseUrl.replace(/\/$/, "")}/${key}` };
  }
  async delete(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

let provider: StorageProvider | undefined;
export function getStorage(): StorageProvider {
  if (provider) return provider;
  if (process.env.STORAGE_PROVIDER === "s3") {
    const { S3_BUCKET, S3_PUBLIC_URL, S3_ENDPOINT, S3_REGION } = process.env;
    if (!S3_BUCKET || !S3_PUBLIC_URL) throw new Error("S3_BUCKET and S3_PUBLIC_URL are required when STORAGE_PROVIDER=s3");
    provider = new S3Storage(new S3Client({ region: S3_REGION ?? "auto", endpoint: S3_ENDPOINT, forcePathStyle: !!S3_ENDPOINT }), S3_BUCKET, S3_PUBLIC_URL);
  } else provider = new LocalDiskStorage();
  return provider;
}
export const setStorage = (p: StorageProvider) => { provider = p; };

/* ---------- upload validation ---------- */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const SIGNATURES: { type: string; ext: string; test: (b: Buffer) => boolean }[] = [
  { type: "image/jpeg", ext: "jpg", test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", ext: "png", test: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/webp", ext: "webp", test: (b) => b.subarray(0, 4).toString("ascii") === "RIFF" && b.subarray(8, 12).toString("ascii") === "WEBP" },
];

/** Detect the real type from magic bytes; the client-declared MIME type and file name are never trusted. */
export function validateImage(data: Buffer): { type: string; ext: string } {
  if (data.length === 0) throw new AppError("VALIDATION", "Empty file");
  if (data.length > MAX_IMAGE_BYTES) throw new AppError("VALIDATION", "File too large (max 5MB)");
  const sig = SIGNATURES.find((s) => s.test(data));
  if (!sig) throw new AppError("VALIDATION", "Only JPEG, PNG and WebP images are allowed");
  return { type: sig.type, ext: sig.ext };
}
