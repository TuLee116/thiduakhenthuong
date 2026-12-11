import Link from "next/link";

/** Thanh chọn 2 loại dữ liệu nhập: ① người ĐƯỢC đánh giá · ② người ĐÁNH GIÁ (phân công chấm) */
const TABS = [
  { key: "duoc", n: "①", title: "Danh sách ĐƯỢC đánh giá", sub: "CBNV cần chấm điểm — không đăng nhập", href: "/quan-tri/nhap-excel" },
  { key: "danh-gia", n: "②", title: "Danh sách NGƯỜI đánh giá", sub: "Phân công ai chấm ai (cột “Người đánh giá”)", href: "/quan-tri/nhap-excel/phan-cong" },
] as const;

export function ImportTabs({ active }: { active: (typeof TABS)[number]["key"] }) {
  return (
    <div className="space-y-2">
      <h1 className="!mb-0">Nhập dữ liệu đánh giá</h1>
      <div className="grid gap-2 sm:grid-cols-2">
        {TABS.map((t) => {
          const on = t.key === active;
          return (
            <Link key={t.key} href={t.href} aria-current={on ? "page" : undefined}
              className={`rounded-xl border-2 p-3 no-underline transition ${on ? "border-sky-600 bg-sky-50 dark:bg-sky-950/40" : "border-slate-200 hover:border-sky-300 dark:border-slate-700"}`}>
              <div className={`font-semibold ${on ? "text-sky-800 dark:text-sky-200" : "text-slate-800 dark:text-slate-200"}`}>{t.n} {t.title}</div>
              <div className="text-xs text-slate-500">{t.sub}</div>
            </Link>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">Thứ tự: nhập <b>①</b> trước rồi <b>②</b> (② khớp theo họ tên đã có ở ①). Người đánh giá cần là <b>tài khoản đánh giá</b> để đăng nhập — cấp ở <Link href="/quan-tri/tai-khoan">Quản trị → Tài khoản</Link>.</p>
    </div>
  );
}
