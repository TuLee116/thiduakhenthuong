"use client";
export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card space-y-2">
      <h1>Có lỗi xảy ra</h1>
      <p className="muted">{error.message.includes("quyền") ? error.message : "Vui lòng thử lại. Nếu lỗi lặp lại, liên hệ quản trị."}</p>
      <button className="btn" onClick={reset}>Thử lại</button>
    </div>
  );
}
