import { describe, expect, it } from "vitest";
import { loginDestination, safeNext } from "@/lib/next-path";

describe("Màn hình sau đăng nhập", () => {
  it("từ trang chủ → Tổng quan; liên kết cụ thể → quay lại đúng trang; chặn chuyển hướng ra ngoài", () => {
    expect(loginDestination(safeNext(undefined))).toBe("/tong-quan");
    expect(loginDestination(safeNext("/"))).toBe("/tong-quan");
    expect(loginDestination(safeNext("/kpi-cum/abc"))).toBe("/kpi-cum/abc");
    expect(loginDestination(safeNext("//evil.com"))).toBe("/tong-quan");
  });
});
