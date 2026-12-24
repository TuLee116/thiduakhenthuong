import { describe, expect, it } from "vitest";
import { actionLabel, diffRows, fmtValue, listChange } from "@/lib/audit-labels";

describe("Nhật ký dễ đọc", () => {
  it("mã thao tác → câu tiếng Việt; vai trò / quyền / trạng thái / ngày → chữ; danh sách đổi thứ tự = không đổi; thêm / bỏ", () => {
    expect(actionLabel("admin.grants_changed")).toBe("Cấp / đổi quyền quản trị");
    expect(actionLabel("vote.close")).toBe("Đóng bình chọn");
    expect(actionLabel("khac.la")).toBe("khac.la"); // chưa có nhãn: giữ mã gốc
    const n = new Map([["cmxabcdefghijklmnopqrstuv", "Đỗ Nhất Khoa"]]);
    expect(fmtValue("roles", ["INSPECTOR", "REPORT_VIEWER"], n)).toBe("Cấp 2 – Ban Kiểm soát, Xem báo cáo");
    expect(fmtValue("modules", ["tai-khoan"], n)).toBe("Tài khoản");
    expect(fmtValue("userId", "cmxabcdefghijklmnopqrstuv", n)).toBe("Đỗ Nhất Khoa");
    expect(fmtValue("active", false, n)).toBe("Không");
    expect(diffRows({ roles: ["A", "B"] }, { roles: ["B", "A"] })).toEqual([]);
    expect(listChange("modules", ["tai-khoan"], ["tai-khoan", "tieu-chi"], n)).toBe("Thêm: Hệ quy chiếu");
    expect(diffRows(null, { code: "x" }, "auth.login_failed")[0].label).toBe("ID đăng nhập đã nhập");
  });
});
