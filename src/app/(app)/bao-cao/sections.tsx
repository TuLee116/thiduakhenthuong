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
  summary: (r: PeriodReport) => { n: number; unit: string; p: Progress | null; /** điểm bình quân thang 100 (hoặc %) */ avgNum: number | null; avgLabel: string; /** nhãn không đổi theo phạm vi xem */ avgFixed?: boolean; /** chỉ số riêng của giải */ extra?: { v: number; l: string; sub?: string; warn?: boolean } };
  Overview: (p: SecProps) => React.ReactNode; Report: (p: SecProps) => React.ReactNode;
  /** Nút thêm ở đầu trang mục (cạnh Xuất Excel) */
  Actions?: (p: { r: PeriodReport }) => React.ReactNode;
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


const L2_SEE = ["IN_REVIEW", "RETURNED", "PENDING_FINAL", "FINALIZED"], L3_SEE = ["PENDING_FINAL", "FINALIZED"];
/** Phiếu chưa đến lượt người xem mở (giữ độc lập giữa các cấp) → nhãn lý do; null = mở được */
export function lockOf(r: PeriodReport, status: string): string | null {
  const a = r.access;
  if (!r.all || a.admin) return null; // Cấp 1: chỉ phiếu mình chấm · quản trị đợt: mọi phiếu
  if ((a.l2 && L2_SEE.includes(status)) || (a.l3 && L3_SEE.includes(status)) || (a.wide && status === "FINALIZED")) return null;
  return status === "DRAFT" || status === "RETURNED" ? "Chờ Cấp 1 gửi" : status === "IN_REVIEW" ? "Chờ BKS chuyển Lãnh đạo" : status === "PENDING_FINAL" ? "Chờ Lãnh đạo chốt" : "Chưa đến lượt xem";
}
/** Tên phiếu: mở được → liên kết; chưa đến lượt → chữ thường + nhãn lý do */
export function SheetLink({ r, status, href, children }: { r: PeriodReport; status: string; href: string; children: React.ReactNode }) {
  const lock = lockOf(r, status);
  if (!lock) return <Link href={href} className="row-link">{children}</Link>;
  return <span title={`Chưa mở được phiếu: ${lock}. BKS (Cấp 2) xem khi Cấp 1 đã gửi; Ban Lãnh đạo (Cấp 3) xem khi BKS đã chuyển lên.`}><span className="font-semibold">{children}</span> <span className="whitespace-nowrap text-[11px] text-[var(--shell-muted)]">🔒 {lock}</span></span>;
}
