import Link from "next/link";

/** Thanh chọn 2 loại dữ liệu nhập: ① người ĐƯỢC đánh giá · ② người ĐÁNH GIÁ (phân công chấm) */
const TABS = [
  { key: "duoc", n: "1", title: "CBNV được đánh giá", sub: "Danh sách CBNV cần đánh giá", href: "/quan-tri/nhap-excel" },
  { key: "danh-gia", n: "2", title: "Phân công chấm", sub: "Ai chấm ai · kiêm nhiệm · đủ / chưa đủ 6 tháng", href: "/quan-tri/nhap-excel/phan-cong" },
  { key: "kiem-tra", n: "3", title: "Kiểm tra dữ liệu", sub: "Tìm lỗi · xuất Excel để sửa", href: "/quan-tri/nhap-excel/kiem-tra" },
] as const;

export function ImportTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <div className="space-y-3">
      <h1 className="!mb-0">Nhập dữ liệu đánh giá</h1>
      <nav className="ik-tabs" aria-label="Loại dữ liệu nhập">
        {TABS.map((t, i) => {
          const on = t.key === active;
          return (
            <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined} className={`ik-tab no-underline ${on ? "is-on" : ""}`}>
              <span className="ik-n" aria-hidden>{t.n}</span>
              <span className="min-w-0"><span className="ik-tab-t">{t.title}</span><span className="ik-tab-s">{t.sub}</span></span>
              {i < TABS.length - 1 && <span className="ik-tab-arrow" aria-hidden>→</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
