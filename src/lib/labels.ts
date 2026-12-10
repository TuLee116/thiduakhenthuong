import type { EvalStatus, PeriodStatus, Role, StepStatus } from "@prisma/client";

export const ROLE_LABEL: Record<Role, string> = {
  BOARD: "HĐQT",
  EMPLOYEE: "CBNV",
  MANAGER: "Cấp 1 – Đại diện chấm",
  FUNCTIONAL_BOARD: "BĐH chức năng",
  FINALIZER: "Cấp 3 – Ban Lãnh đạo",
  REPORT_VIEWER: "Xem báo cáo",
  ADMIN: "Chủ quản trị",
  INSPECTOR: "Cấp 2 – Ban Kiểm soát",
};

export const EVAL_STATUS: Record<EvalStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Nháp", cls: "bg-slate-100 text-slate-700" },
  IN_REVIEW: { label: "Đang duyệt", cls: "bg-blue-100 text-blue-800" },
  RETURNED: { label: "Trả bổ sung", cls: "bg-amber-100 text-amber-800" },
  PENDING_FINAL: { label: "Chờ chốt", cls: "bg-violet-100 text-violet-800" },
  FINALIZED: { label: "Đã chốt", cls: "bg-emerald-100 text-emerald-800" },
};

export const STEP_STATUS: Record<StepStatus, string> = {
  WAITING: "Chưa tới lượt",
  PENDING: "Đang chờ",
  APPROVED: "Đã xác nhận",
  RETURNED: "Đã trả",
};

export const PERIOD_STATUS: Record<PeriodStatus, { label: string; cls: string }> = {
  DRAFT: { label: "Đang cấu hình", cls: "bg-slate-100 text-slate-700" },
  OPEN: { label: "Đang mở", cls: "bg-emerald-100 text-emerald-800" },
  CLOSED: { label: "Đã đóng nộp", cls: "bg-amber-100 text-amber-800" },
  PUBLISHED: { label: "Đã công bố", cls: "bg-blue-100 text-blue-800" },
};

export const fmtDate = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "—";
export const fmtDateTime = (d: Date | string | null | undefined) =>
  d ? new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }) : "—";
export const fmtNum = (v: string | number | null | undefined) =>
  v === null || v === undefined || v === "" ? "—" : Number(v).toLocaleString("vi-VN", { maximumFractionDigits: 2 });
