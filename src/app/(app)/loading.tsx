/** Hiện ngay khi bấm chuyển trang (menu, lọc, phân trang) trong lúc chờ máy chủ — không để màn hình đứng im */
export default function Loading() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <span className="sr-only">Đang tải…</span>
      <div className="nav-progress" aria-hidden />
      <div className="skel h-8 w-64" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skel h-24" />)}</div>
      <div className="skel h-72" />
    </div>
  );
}
