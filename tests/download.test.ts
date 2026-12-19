import { describe, expect, it } from "vitest";
import { attachment } from "@/lib/download";

describe("Tên file tải về", () => {
  it("mã đợt có dấu tiếng Việt / ký tự đặc biệt vẫn tạo được header (lỗi cũ: Lỗi hệ thống khi BKS xuất Excel)", () => {
    const h = attachment("Thong_tin_cum_ĐGTĐ 2026/12.xlsx");
    expect(h).toBe(`attachment; filename="Thong_tin_cum_DGTD_2026_12.xlsx"; filename*=UTF-8''Thong_tin_cum_%C4%90GT%C4%90%202026%2F12.xlsx`);
    expect(() => new Response("x", { headers: { "Content-Disposition": h } })).not.toThrow();
    expect(attachment("bao-cao-Đợt thi đua.xlsx")).toContain('filename="bao-cao-Dot_thi_dua.xlsx"');
  });
});
