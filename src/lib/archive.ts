import { env } from "./env";
import { logger } from "./logger";

/**
 * Lưu bản sao dữ liệu bị xoá vào KHO GITHUB RIÊNG (private) — mỗi lần xoá 1 file JSON:
 *   luu-tru/<năm>/<tháng>/<thời điểm>-<loại>-<mã>.json
 * Cấu hình (Railway → Variables): ARCHIVE_GITHUB_REPO="chủ/kho", ARCHIVE_GITHUB_TOKEN (fine-grained, chỉ quyền Contents: Read & write của kho đó).
 * KHÔNG dùng kho mã nguồn công khai. Chưa cấu hình → trả null (dữ liệu đầy đủ ghi vào nhật ký thay thế).
 */
export function archiveConfigured() {
  return !!env.archive.repo && !!env.archive.token;
}

export async function archiveDeleted(kind: string, ref: string, data: unknown): Promise<string | null> {
  if (!archiveConfigured()) return null;
  const now = new Date();
  const safe = ref.replace(/[^\w.-]+/g, "_").slice(0, 60) || "x";
  const path = `luu-tru/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, "0")}/${now.toISOString().replace(/[:.]/g, "-")}-${kind}-${safe}.json`;
  const body = JSON.stringify({ kind, ref, deletedAt: now.toISOString(), data }, null, 1);
  try {
    const r = await fetch(`https://api.github.com/repos/${env.archive.repo}/contents/${path}`, {
      method: "PUT",
      headers: { Authorization: `Bearer ${env.archive.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "Content-Type": "application/json", "User-Agent": "tdkt-archive" },
      body: JSON.stringify({ message: `Lưu trữ dữ liệu xoá: ${kind} ${ref}`, content: Buffer.from(body).toString("base64"), branch: env.archive.branch }),
    });
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    return path;
  } catch (e) {
    logger.error("archive.github_failed", { kind, ref, err: e instanceof Error ? e.message : String(e) });
    return null;
  }
}
