/** Video ở trang đăng nhập: link YouTube (mọi dạng) hoặc link thẳng tới tệp video https. "" = không hiện. */
export type VideoSrc = { kind: "youtube"; id: string } | { kind: "file"; url: string };

export function parseVideo(raw: string | null | undefined): VideoSrc | null {
  const s = (raw ?? "").trim();
  if (!s) return null;
  let u: URL;
  try { u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
  if (host === "youtu.be" || host === "youtube.com" || host === "youtube-nocookie.com") {
    const p = u.pathname.split("/").filter(Boolean);
    const id = host === "youtu.be" ? p[0] : p[0] === "watch" ? u.searchParams.get("v") : ["embed", "shorts", "live", "v"].includes(p[0]) ? p[1] : null;
    return id && /^[\w-]{11}$/.test(id) ? { kind: "youtube", id } : null;
  }
  // Trang chạy https: trình duyệt chặn video http
  return u.protocol === "https:" && !u.username && !u.password && /\.(mp4|webm|m4v)$/i.test(u.pathname) ? { kind: "file", url: u.href } : null;
}
export const VIDEO_HINT = "Dán link YouTube, hoặc link https kết thúc bằng .mp4 / .webm. Để trống = ẩn video";
