/**
 * Khung 4 mục của Tổng quan & Báo cáo (mỗi mục 1 file riêng):
 *  1. KQĐG Cá nhân công trình · 2. KQĐG Cá nhân văn phòng · 3. KQĐG Cụm công trình · 4. KQĐG Phòng ban
 */
import Link from "next/link";
import type { PeriodReport } from "@/server/services/reports";

export type Muc = "ct" | "vp" | "cum" | "pb";
export type SecProps = { r: PeriodReport; pid: string; keep: (status: string, ...names: (string | null | undefined)[]) => boolean };
/** 1 mục: thông tin + phần Tổng quan (gọn) + phần Báo cáo (bảng đầy đủ) */
export type SecDef = {
  key: Muc; no: number; title: string; /** Đường dẫn riêng trên menu: /bao-cao/<slug> */ slug: string; has: (r: PeriodReport) => boolean; count: (r: PeriodReport) => number;
  Overview: (p: SecProps) => React.ReactNode; Report: (p: SecProps) => React.ReactNode;
};

/** Mục đang xem: theo tham số ?muc=, không có thì mục đầu tiên có dữ liệu */
export function pickMuc(list: SecDef[], r: PeriodReport, want?: string): SecDef | null {
  const avail = list.filter((s) => s.has(r));
  return avail.find((s) => s.key === want) ?? avail[0] ?? null;
}

/** Thanh chọn mục (giữ đợt + bộ lọc) */
export function SecTabs({ list, r, base, cur, query, path = false }: { list: SecDef[]; r: PeriodReport; base: string; cur: Muc | null; query: Record<string, string | undefined>; path?: boolean }) {
  const avail = list.filter((s) => s.has(r));
  if (!avail.length) return null;
  // path: mỗi mục 1 đường dẫn (/bao-cao/<slug>, khớp menu trái) · không: tham số ?muc=
  const href = (k: Muc) => { const d = list.find((x) => x.key === k)!; return `${path ? `${base}/${d.slug}` : base}?${new URLSearchParams(Object.entries(path ? query : { ...query, muc: k }).filter(([, v]) => v) as [string, string][]).toString()}`; };
  return (
    <nav className="sec-tabs" aria-label="Các mục kết quả đánh giá">
      {avail.map((s) => (
        <Link key={s.key} href={href(s.key)} aria-current={cur === s.key ? "page" : undefined}>
          <span className="sec-tab-no">{s.no}</span><span>{s.title}</span><small>{s.count(r)}</small>
        </Link>
      ))}
    </nav>
  );
}

/** Đầu mục: tiêu đề + liên kết bảng tổng hợp đầy đủ */
export function SecHead({ title, sub, href }: { title: string; sub?: string; href?: string }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <h2 className="!mb-0">{title}</h2>
      {sub && <span className="text-sm text-[var(--shell-muted)]">{sub}</span>}
      {href && <Link href={href} className="btn btn-sm ml-auto no-underline">Bảng tổng hợp đầy đủ →</Link>}
    </div>
  );
}

export const avg = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => typeof x === "number"); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; };
export const Empty = ({ cols }: { cols: number }) => <tr><td colSpan={cols} className="py-5 text-center text-[var(--shell-muted)]">Không có phiếu phù hợp.</td></tr>;

/** Màu thanh tỷ lệ đạt theo mức (≥95 Xuất sắc · ≥85 Tốt · ≥75 Đạt · còn lại Cần cải thiện) — chỉ để đọc nhanh */
export const tone = (v: number | null) => (v === null ? null : v >= 95 ? "Xuất sắc" : v >= 85 ? "Tốt" : v >= 75 ? "Đạt" : "Cần cải thiện");
