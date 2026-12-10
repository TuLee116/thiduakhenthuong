"use client";
/**
 * Sau khi deploy bản mới, trang đang mở có thể hỏi tệp mã của bản cũ (đã bị thay) → ChunkLoadError.
 * Gặp lỗi này thì tải lại trang 1 lần để lấy bản mới (nhớ trong sessionStorage để không lặp vô hạn).
 */
export function isChunkError(e: unknown) {
  const m = e instanceof Error ? `${e.name} ${e.message}` : String(e);
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Failed to fetch dynamically imported module|Importing a module script failed/i.test(m);
}
export function reloadOnceForChunk(e: unknown) {
  if (typeof window === "undefined" || !isChunkError(e)) return false;
  const key = "tdkt-chunk-reload";
  const last = Number(sessionStorage.getItem(key) ?? 0);
  if (Date.now() - last < 30_000) return false; // vừa tải lại mà vẫn lỗi → hiện thông báo
  sessionStorage.setItem(key, String(Date.now()));
  window.location.reload();
  return true;
}
