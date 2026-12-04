import { welcomeSite } from "@/config/welcome";

/**
 * Website công ty có cho phép nhúng (iframe) không — kiểm tra header X-Frame-Options / CSP frame-ancestors của chính website.
 * Kết quả lưu 1 giờ; lỗi mạng/hết giờ → coi như không nhúng được (Welcome hiện ảnh + liên kết mở tab mới, không treo trang).
 */
let cache: { at: number; ok: boolean } | null = null;
const TTL = 60 * 60 * 1000;

export function frameAllowed(h: Headers): boolean {
  const xfo = (h.get("x-frame-options") ?? "").toLowerCase();
  if (xfo.includes("deny") || xfo.includes("sameorigin")) return false;
  const csp = (h.get("content-security-policy") ?? "").toLowerCase();
  const fa = csp.split(";").map((s) => s.trim()).find((s) => s.startsWith("frame-ancestors"));
  if (fa && !/\s\*(\s|$)/.test(fa + " ")) return false; // chỉ chấp nhận frame-ancestors *
  return true;
}

export async function companySite() {
  // COMPANY_SITE_URL (tuỳ chọn) ghi đè địa chỉ trong cấu hình; đặt rỗng để tắt
  const url = process.env.COMPANY_SITE_URL ?? welcomeSite.url;
  const label = url ? new URL(url).hostname.replace(/^www\./, "") : welcomeSite.label;
  if (!url) return null;
  if (!cache || Date.now() - cache.at > TTL) {
    let ok = false;
    try {
      const r = await fetch(url, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(2500), cache: "no-store" });
      ok = r.ok && frameAllowed(r.headers);
      await r.body?.cancel();
    } catch {
      ok = false;
    }
    cache = { at: Date.now(), ok };
  }
  return { url, label, embed: cache.ok };
}
