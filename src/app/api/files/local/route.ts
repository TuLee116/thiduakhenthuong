import { readLocalSigned } from "@/lib/storage";

/** Chỉ dùng khi STORAGE_DRIVER=local (phát triển). Liên kết ký HMAC, hết hạn nhanh. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const buf = await readLocalSigned(u.searchParams.get("key") ?? "", Number(u.searchParams.get("exp")), u.searchParams.get("sig") ?? "");
  if (!buf) return new Response("Liên kết không hợp lệ hoặc đã hết hạn", { status: 403 });
  const name = u.searchParams.get("name") ?? "file";
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "no-store",
    },
  });
}
