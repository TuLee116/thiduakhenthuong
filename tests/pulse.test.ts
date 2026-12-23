import { describe, expect, it } from "vitest";
import { bumpPulse, isDataWrite, pulse } from "@/lib/pulse";
import { canPrefetch, isLive, pulseDiff } from "@/components/live-paths";

describe("nhịp dữ liệu (realtime)", () => {
  it("mỗi lần ghi tăng 1; đọc không tăng", () => {
    const a = pulse();
    expect(pulse()).toBe(a);
    expect(pulseDiff(a, bumpPulse())).toBe("own");
    expect(pulseDiff(a, bumpPulse())).toBe("other"); // 2 lần ghi: có cả người khác
    expect(pulseDiff("cu.9", pulse())).toBe("other"); // máy chủ khởi động lại
    expect(pulseDiff(null, a)).toBe("same");
  });
  it("chỉ thao tác đổi số liệu mới báo", () => {
    expect(isDataWrite("/api/kpi-cum/1", "PUT")).toBe(true);
    expect(isDataWrite("/api/kpi-cum/1", "GET")).toBe(false);
    expect(isDataWrite("/api/auth/login", "POST")).toBe(false);
    expect(isDataWrite("/api/admin/import/preview", "POST")).toBe(false);
  });
  it("trang phiếu đang nhập: không tự cập nhật, không dùng bản tải sẵn", () => {
    for (const p of ["/kpi-bch/abc123", "/kpi-cum/86c1ed69", "/phieu-tu-luan/x", "/binh-chon/x", "/de-xuat/x"]) { expect(isLive(p)).toBe(false); expect(canPrefetch(p)).toBe(false); }
    for (const p of ["/tong-quan", "/kpi-bch", "/bao-cao/phong-ban", "/kpi-cum/tong-hop"]) expect(isLive(p)).toBe(true);
    expect(isLive("/quan-tri/to-chuc")).toBe(false);
    expect(canPrefetch("/quan-tri/to-chuc")).toBe(true);
  });
});
