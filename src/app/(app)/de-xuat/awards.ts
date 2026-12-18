/** Danh hiệu đề xuất khen thưởng (quản trị sửa được) — dùng chung cho BTH, phiếu đề xuất, BKS duyệt */
export type AwardOpt = { code: string; name: string; short: string; needsText: boolean; active: boolean; base: boolean };
export const awardOf = (list: AwardOpt[], code: string) => list.find((x) => x.code === code);
/** Tên hiển thị: tên danh hiệu (+ nội dung ghi rõ nếu danh hiệu cần ghi rõ) */
export const awardLabel = (list: AwardOpt[], code: string, other?: string | null) => {
  const a = awardOf(list, code);
  return `${a?.name ?? code}${a?.needsText && other?.trim() ? `: ${other.trim()}` : ""}`;
};
export const awardNeedsText = (list: AwardOpt[], code: string) => !!awardOf(list, code)?.needsText;
/** Lựa chọn trong ô chọn: danh hiệu đang dùng + danh hiệu hiện tại (kể cả đã ẩn, để không mất giá trị cũ) */
export const awardChoices = (list: AwardOpt[], current: string) => list.filter((x) => x.active || x.code === current);
/** Mã có trần suất riêng (BKS đặt) */
export const CAP_AWARDS = ["XS", "TOT", "KHAC"] as const;
export const isCapAward = (k: string): k is (typeof CAP_AWARDS)[number] => (CAP_AWARDS as readonly string[]).includes(k);
