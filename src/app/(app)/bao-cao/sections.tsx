/**
 * Khung 4 mục của Tổng quan & Báo cáo (mỗi mục 1 file riêng):
 *  1. Giải Tập thể Công trình · 2. Giải Tập thể Khối Phòng/Ban · 3. Giải Cá nhân Công trình · 4. Giải Cá nhân Khối Phòng/Ban
 */
import Link from "next/link";
import type { PeriodReport } from "@/server/services/reports";

export type Muc = "ct" | "vp" | "cum" | "pb";
/** order: "rank" = theo xếp hạng (mặc định) · "list" = theo danh sách ban đầu (mã / thứ tự danh mục) */
export type SecProps = { r: PeriodReport; pid: string; keep: (status: string, ...names: (string | null | undefined)[]) => boolean; order?: "rank" | "list" };
/** So sánh chữ có số tự nhiên (CT2 < CT10), tiếng Việt */
export const natural = (a: string | null | undefined, b: string | null | undefined) => (a ?? "").localeCompare(b ?? "", "vi", { numeric: true, sensitivity: "base" });
/** 1 mục: thông tin + phần Tổng quan (gọn) + phần Báo cáo (bảng đầy đủ) */
export type SecDef = {
  key: Muc; no: number; title: string; /** Đường dẫn riêng trên menu: /bao-cao/<slug> */ slug: string; has: (r: PeriodReport) => boolean; count: (r: PeriodReport) => number;
  /** Tên giải trên Tổng quan */ award: string;
  /** Tiêu chí chấm (điểm tối đa · điểm bình quân · tỷ lệ đạt) — dùng ở Tổng quan và biểu đồ của mục */
  criteria: (r: PeriodReport) => Crit[];
  /** Số liệu cho box giải ở Tổng quan */
  summary: (r: PeriodReport) => { n: number; unit: string; p: Progress | null; /** điểm bình quân thang 100 (hoặc %) */ avgNum: number | null; avgLabel: string; /** chỉ số riêng của giải */ extra?: { v: number; l: string; sub?: string; warn?: boolean } };
  Overview: (p: SecProps) => React.ReactNode; Report: (p: SecProps) => React.ReactNode;
};
type Progress = NonNullable<PeriodReport["site"]>["progress"];
/** 1 tiêu chí chấm: max = điểm tối đa (null nếu khác nhau theo đối tượng → maxNote) */
export type Crit = { id: string; code: string; label: string; max: number | null; maxNote?: string; score: number | null; rate: number | null };

/** Mục đang xem: theo tham số ?muc=, không có thì mục đầu tiên có dữ liệu */
export function pickMuc(list: SecDef[], r: PeriodReport, want?: string): SecDef | null {
  const avail = list.filter((s) => s.has(r));
  return avail.find((s) => s.key === want) ?? avail[0] ?? null;
}

/** Đầu mục: tiêu đề + liên kết bảng tổng hợp đầy đủ */
export function SecHead({ title, sub, href }: { title: string; sub?: string; href?: string }) {
  return (
    <header className="crit-head !mb-1">
      <div className="min-w-0"><h2 className="crit-title">{title}</h2>{sub && <span className="crit-sub">{sub}</span>}</div>
      {href && <Link href={href} className="crit-link no-underline">Bảng tổng hợp đầy đủ →</Link>}
    </header>
  );
}

export const avg = (xs: (number | null | undefined)[]) => { const v = xs.filter((x): x is number => typeof x === "number"); return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100 : null; };
export const Empty = ({ cols }: { cols: number }) => <tr><td colSpan={cols} className="py-5 text-center text-[var(--shell-muted)]">Không có phiếu phù hợp.</td></tr>;

/** Màu thanh tỷ lệ đạt theo mức (≥95 Xuất sắc · ≥85 Tốt · ≥75 Đạt · còn lại Cần cải thiện) — chỉ để đọc nhanh */
export const tone = (v: number | null) => (v === null ? null : v >= 95 ? "Xuất sắc" : v >= 85 ? "Tốt" : v >= 75 ? "Đạt" : "Cần cải thiện");
