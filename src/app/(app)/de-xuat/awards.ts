/** Danh hiệu đề xuất khen thưởng (quản trị sửa được) — dùng chung cho BTH, phiếu đề xuất, BKS duyệt */
export type AwardOpt = { code: string; name: string; short: string; needsText: boolean; active: boolean; /** ALL · FULL (đủ 6 tháng) · NEW (chưa đủ 6 tháng) */ tenure?: "ALL" | "FULL" | "NEW" };
/** Danh hiệu cho được người này không (short = chưa đủ 6 tháng) */
export const tenureOk = (a: AwardOpt | undefined, short: boolean) => !a || !a.tenure || a.tenure === "ALL" || (a.tenure === "FULL" ? !short : short);
export const TENURE_HINT = { FULL: "chỉ CBNV đủ 6 tháng", NEW: "chỉ CBNV chưa đủ 6 tháng" } as const;
/** Giải khác (ngoài Xuất sắc / Tốt): mỗi Cấp 1 chỉ đề xuất 1 người cho 1 giải trong cả đợt */
export const isOther = (code: string) => !!code && code !== "XS" && code !== "TOT";
export const awardOf = (list: AwardOpt[], code: string) => list.find((x) => x.code === code);
/** Tên hiển thị: tên danh hiệu (+ nội dung ghi rõ nếu danh hiệu cần ghi rõ) */
export const awardLabel = (list: AwardOpt[], code: string, other?: string | null) => {
  if (!code) return "— Chưa chọn danh hiệu —";
  const a = awardOf(list, code);
  return `${a?.name ?? code}${a?.needsText && other?.trim() ? `: ${other.trim()}` : ""}`;
};
export const awardNeedsText = (list: AwardOpt[], code: string) => !!awardOf(list, code)?.needsText;
/** Lựa chọn trong ô chọn: danh hiệu đang dùng + danh hiệu hiện tại (kể cả đã ẩn, để không mất giá trị cũ) */
/** Tên ngắn của danh hiệu (ô chọn giải, chip màu): tên ngắn đã đặt, không có thì rút gọn "Hoàn thành … nhiệm vụ" */
export const shortAward = (a: Pick<AwardOpt, "name" | "short">) => {
  const sh = a.short?.trim() ?? "";
  if (sh && sh.toLowerCase() !== a.name.trim().toLowerCase() && sh.length <= 18) return sh;
  const t = a.name.replace(/^hoàn thành\s+/i, "").replace(/\s+nhiệm vụ$/i, "").trim();
  return t ? t[0].toUpperCase() + t.slice(1) : a.name;
};
export const awardChoices = (list: AwardOpt[], current: string) => list.filter((x) => x.active || x.code === current);
