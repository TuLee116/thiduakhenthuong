import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { getUiSettings, resetUiSettings, saveUiSettings, UI_DEFAULTS, type UiSettings } from "@/server/services/ui-settings";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture({ open: false }); });
const edit = (patch: (u: UiSettings) => void) => { const u = structuredClone(UI_DEFAULTS) as UiSettings; patch(u); return u; };

describe("Quản trị → Giao diện", () => {
  it("Chưa lưu → dùng mặc định; lưu → áp dụng; khôi phục → mặc định; ghi nhật ký", async () => {
    expect(await getUiSettings()).toEqual(UI_DEFAULTS);
    const u = edit((x) => { x.welcome.heading = "Vinh danh 2026"; x.layout.headingSize = "md"; x.credit.line2 = ""; });
    await saveUiSettings(f.adminA, u);
    const got = await prisma.siteSetting.findUniqueOrThrow({ where: { key: "ui" } });
    expect(got.value).toMatchObject({ welcome: { heading: "Vinh danh 2026" }, layout: { headingSize: "md" }, credit: { line2: "" } });
    await resetUiSettings(f.adminA);
    expect(await prisma.siteSetting.count()).toBe(0);
    const log = await prisma.auditLog.findMany({ where: { entityType: "SiteSetting" }, orderBy: { at: "asc" } });
    expect(log.map((l) => l.action)).toEqual(["ui.settings_saved", "ui.settings_reset"]);
  });

  it("Kiểm tra dữ liệu: tiêu đề trống, quá dài, giá trị bố cục lạ → từ chối; chỉ quản trị được lưu", async () => {
    await expect(saveUiSettings(f.adminA, edit((x) => { x.welcome.heading = "   "; }))).rejects.toThrow();
    await expect(saveUiSettings(f.adminA, edit((x) => { x.welcome.office = "x".repeat(61); }))).rejects.toThrow();
    await expect(saveUiSettings(f.adminA, edit((x) => { (x.layout as Record<string, unknown>).headingSize = "xl"; }))).rejects.toThrow();
    await expectCode(saveUiSettings(await actorOf(f.tpA), UI_DEFAULTS), "FORBIDDEN");
    expect(await prisma.siteSetting.count()).toBe(0);
  });

  it("Bản lưu cũ thiếu trường → tự bổ sung mặc định; dữ liệu hỏng → mặc định (không sập trang)", async () => {
    await prisma.siteSetting.create({ data: { key: "ui", value: { welcome: { heading: "Cũ" } } } });
    const a = await getUiSettings();
    expect(a.welcome.heading).toBe("Cũ");
    expect(a.layout).toEqual(UI_DEFAULTS.layout);
    // Trường cũ đã bỏ (thẻ chọn khối) trong bản lưu → bỏ qua, không lỗi
    await prisma.siteSetting.update({ where: { key: "ui" }, data: { value: { welcome: { heading: "Cũ", officeDesc: "x" }, layout: { choices: "row", order: "site-first" } } } });
    expect((await getUiSettings()).welcome.heading).toBe("Cũ");
    await prisma.siteSetting.update({ where: { key: "ui" }, data: { value: { layout: { headingSize: 123 } } } });
    expect(await getUiSettings()).toEqual(UI_DEFAULTS);
  });
});
