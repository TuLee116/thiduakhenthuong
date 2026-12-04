import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { homeFor } from "@/lib/home";

describe("Màn hình sau đăng nhập", () => {
  it("HĐQT vào thẳng Tổng quan; vai trò khác theo trang đã chọn", () => {
    expect(homeFor([Role.EMPLOYEE, Role.BOARD])).toBe("/tong-quan");
    expect(homeFor([Role.EMPLOYEE, Role.MANAGER, Role.FINALIZER])).toBeNull();
    expect(homeFor([])).toBeNull();
  });
});
