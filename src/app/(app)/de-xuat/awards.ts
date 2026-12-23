/** Danh hiệu đề xuất khen thưởng (quản trị sửa được) — dùng chung cho BTH, phiếu đề xuất, BKS duyệt */
export type AwardOpt = { code: string; name: string; short: string; needsText: boolean; active: boolean; /** ALL · FULL (đủ 6 tháng) · NEW (chưa đủ 6 tháng) */ tenure?: "ALL" | "FULL" | "NEW" };
/** Danh hiệu cho được người này không (short = chưa đủ 6 tháng) */
export const tenureOk = (a: AwardOpt | undefined, short: boolean) => !a || !a.tenure || a.tenure === "ALL" || (a.tenure === "FULL" ? !short : short);
export const TENURE_HINT = { FULL: "chỉ CBNV đủ 6 tháng", NEW: "chỉ CBNV chưa đủ 6 tháng" } as const;
export const awardOf = (list: AwardOpt[], code: string) => list.find((x) => x.code === code);
/** Tên hiển thị: tên danh hiệu (+ nội dung ghi rõ nếu danh hiệu cần ghi rõ) */
export const awardLabel = (list: AwardOpt[], code: string, other?: string | null) => {
  if (!code) return "— Chưa chọn danh hiệu —";
  const a = awardOf(list, code);
  return `${a?.name ?? code}${a?.needsText && other?.trim() ? `: ${other.trim()}` : ""}`;
};
export const awardNeedsText = (list: AwardOpt[], code: string) => !!awardOf(list, code)?.needsText;
/** Lựa chọn trong ô chọn: danh hiệu đang dùng + danh hiệu hiện tại (kể cả đã ẩn, để không mất giá trị cũ) */
export const awardChoices = (list: AwardOpt[], current: string) => list.filter((x) => x.active || x.code === current);
