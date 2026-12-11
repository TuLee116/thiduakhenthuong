/**
 * Kho minh chứng riêng tư.
 *  - s3:    S3-compatible (Railway Bucket, Cloudflare R2, MinIO, AWS S3). Tải xuống bằng presigned URL ngắn hạn.
 *  - local: chỉ cho phát triển/kiểm thử. Liên kết tải ký HMAC, hết hạn sau EVIDENCE_URL_TTL_SECONDS.
 */
import { createHmac, timingSafeEqual } from "crypto";
import { promises as fs } from "fs";
import path from "path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env, flag } from "./env";

export const ALLOWED_TYPES: Record<string, string[]> = {
  "application/pdf": [".pdf"],
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
};

/** Kiểm tra chữ ký tệp (magic bytes) để chống đổi đuôi */
export function sniffType(buf: Buffer): string | null {
  if (buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04) return "zip"; // xlsx/docx
  return null;
}

const driver = () => (process.env.STORAGE_DRIVER ?? "local") as "s3" | "local";

let s3: S3Client | null = null;
function client() {
  s3 ??= new S3Client({
    endpoint: process.env.S3_ENDPOINT || undefined,
    region: process.env.S3_REGION || "auto",
    forcePathStyle: flag(process.env.S3_FORCE_PATH_STYLE),
    credentials: {
      accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
      secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    },
  });
  return s3;
}
const bucket = () => process.env.S3_BUCKET ?? "";
const localRoot = () => path.resolve(process.env.LOCAL_STORAGE_DIR ?? ".storage");

function localSecret() {
  const s = process.env.LOCAL_STORAGE_SECRET ?? "";
  if (s.length < 32) throw new Error("LOCAL_STORAGE_SECRET phải có ít nhất 32 ký tự");
  return s;
}

export async function putObject(key: string, body: Buffer, contentType: string) {
  if (driver() === "s3") {
    await client().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: contentType }));
    return;
  }
  const p = path.join(localRoot(), key);
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, body);
}

export async function deleteObject(key: string) {
  if (driver() === "s3") {
    await client().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key }));
    return;
  }
  await fs.rm(path.join(localRoot(), key), { force: true });
}

/** Liên kết tải ngắn hạn — chỉ gọi sau khi đã kiểm tra quyền */
export async function signedDownloadUrl(key: string, fileName: string) {
  const ttl = env.evidenceUrlTtl;
  const disposition = `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`;
  if (driver() === "s3") {
    return getSignedUrl(
      client(),
      new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: disposition }),
      { expiresIn: ttl },
    );
  }
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const sig = createHmac("sha256", localSecret()).update(`${key}:${exp}`).digest("base64url");
  return `/api/files/local?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}&name=${encodeURIComponent(fileName)}`;
}

export async function readLocalSigned(key: string, exp: number, sig: string) {
  if (driver() !== "local") return null;
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return null;
  const expect = createHmac("sha256", localSecret()).update(`${key}:${exp}`).digest();
  const got = Buffer.from(sig, "base64url");
  if (got.length !== expect.length || !timingSafeEqual(got, expect)) return null;
  const root = localRoot();
  const p = path.resolve(root, key);
  if (!p.startsWith(root + path.sep)) return null;
  return fs.readFile(p);
}

export async function storageHealthy() {
  return driver() === "local" || Boolean(bucket() && process.env.S3_ACCESS_KEY_ID);
}
