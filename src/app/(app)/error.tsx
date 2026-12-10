"use client";
import { useEffect, useState } from "react";
import { isChunkError, reloadOnceForChunk } from "@/lib/chunk-reload";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  const chunk = isChunkError(error);
  const [reloading, setReloading] = useState(chunk);
  useEffect(() => { if (chunk && !reloadOnceForChunk(error)) setReloading(false); }, [chunk, error]);
  if (reloading) return <div className="card muted text-sm">Hệ thống vừa được cập nhật — đang tải lại trang…</div>;
  return (
    <div className="card space-y-2">
      <h1>Có lỗi xảy ra</h1>
      <p className="muted">{chunk ? "Hệ thống vừa được cập nhật. Vui lòng tải lại trang (F5)." : error.message.includes("quyền") ? error.message : "Vui lòng thử lại. Nếu lỗi lặp lại, liên hệ quản trị."}</p>
      <button className="btn" onClick={() => (chunk ? window.location.reload() : reset())}>{chunk ? "Tải lại trang" : "Thử lại"}</button>
    </div>
  );
}
