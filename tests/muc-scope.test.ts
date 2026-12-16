import { describe, expect, it } from "vitest";
import { mucOf } from "@/server/services/access";

describe("Giải được xem ở Tổng quan / Kết quả đánh giá", () => {
  it("xem toàn bộ → cả 4 giải; người chấm → chỉ giải có phiếu mình chấm", () => {
    expect(mucOf({ all: true })).toEqual(["cum", "pb", "ct", "vp"]);
    expect(mucOf({ all: false, siteIds: ["s"], blockIds: [], assigned: 0 })).toEqual(["cum"]);
    expect(mucOf({ all: false, siteIds: [], blockIds: ["b"], assigned: 0 })).toEqual(["pb", "vp"]);
    expect(mucOf({ all: false, siteIds: ["s"], blockIds: [], assigned: 3 })).toEqual(["cum", "ct", "vp"]);
    expect(mucOf({ all: false, siteIds: [], blockIds: [], assigned: 0 })).toEqual([]);
  });
});
