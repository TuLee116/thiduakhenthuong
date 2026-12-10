import { beforeEach, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { canAdmin } from "@/lib/auth";
import { moduleForPath } from "@/config/admin-modules";
import { setAdminGrants, listAdminGrants } from "@/server/services/admin-perms";
import { setRoles } from "@/server/services/accounts";
import { deleteOrgItem } from "@/server/services/org";
import { actorOf, buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture({ open: false }); });

describe("Phân quyền quản trị theo mục", () => {
  it("Đường dẫn → mục; không nhận diện được → chỉ chủ hệ thống", () => {
    expect(moduleForPath("/quan-tri")).toBe("tong-quan");
    expect(moduleForPath("/quan-tri/tai-khoan")).toBe("tai-khoan");
    expect(moduleForPath("/api/admin/accounts/abc/temp")).toBe("tai-khoan");
    expect(moduleForPath("/quan-tri/dot-xet/xyz")).toBe("dot-xet");
    expect(moduleForPath("/api/admin/evaluations/1/reassign")).toBe("dot-xet");
    expect(moduleForPath("/api/admin/criteria-sets")).toBe("tieu-chi");
    expect(moduleForPath("/api/admin/users")).toBe("any");
    expect(moduleForPath("/quan-tri/phan-quyen")).toBe("owner");
    expect(moduleForPath("/api/admin/permissions")).toBe("owner");
    expect(moduleForPath("/api/admin/khong-ro")).toBe("owner");
    expect(moduleForPath(null)).toBe("owner");
  });

  it("Chủ hệ thống cấp mục cho người khác; người được cấp chỉ mở đúng mục; thu hồi → mất quyền", async () => {
    const owner = f.adminA;
    expect(canAdmin(owner, "tong-quan") && canAdmin(owner, "owner")).toBe(true);

    await setAdminGrants(owner, { userId: f.tpA.id, modules: ["tai-khoan", "dot-xet"], reason: "Phụ trách đợt xét" });
    let tp = await actorOf(f.tpA);
    expect(tp.roles.has(Role.ADMIN)).toBe(true);
    expect(["tong-quan", "tai-khoan", "dot-xet", "giao-dien", "any", "owner"].map((m) => canAdmin(tp, m as never))).toEqual([false, true, true, false, true, false]);
    expect((await listAdminGrants(owner)).map((r) => [r.loginId, r.isOwner, r.modules.sort().join(",")])).toEqual([["ADMIN", true, ""], ["TPA", false, "dot-xet,tai-khoan"]]);

    // Người được cấp không phân quyền được; chủ hệ thống không bị chỉnh
    await expectCode(setAdminGrants(tp, { userId: f.tpB.id, modules: ["tai-khoan"] }), "FORBIDDEN");
    await expectCode(setAdminGrants(owner, { userId: f.admin.id, modules: [] }), "VALIDATION");

    await setAdminGrants(owner, { userId: f.tpA.id, modules: [] });
    tp = await actorOf(f.tpA);
    expect(tp.roles.has(Role.ADMIN)).toBe(false);
    expect(canAdmin(tp, "any")).toBe(false);
    const log = await prisma.auditLog.findMany({ where: { action: "admin.grants_changed" } });
    expect(log.length).toBe(2);
  });

  it("Hộp Vai trò không cấp/gỡ quyền quản trị", async () => {
    await setRoles(f.adminA, f.emp.id, { roles: [Role.ADMIN, Role.MANAGER], scopes: [] }, "thử");
    expect((await prisma.userRole.findMany({ where: { userId: f.emp.id } })).map((r) => r.role)).toEqual([Role.MANAGER]);
    await setRoles(f.adminA, f.admin.id, { roles: [], scopes: [] }, "thử");
    expect((await prisma.userRole.findMany({ where: { userId: f.admin.id } })).map((r) => r.role)).toEqual([Role.ADMIN]);
  });
});

describe("Xoá danh mục tổ chức", () => {
  it("xoá sạch danh mục; còn người đang thuộc thì chặn; ghi nhật ký", async () => {
    const owner = f.adminA;
    const b = await prisma.block.create({ data: { code: "TAM", name: "Khối tạm" } });
    const d = await prisma.department.create({ data: { code: "TAM", name: "Phòng tạm", blockId: b.id } });
    // Mục chưa từng dùng: xoá được ngay, không cần chuyển "Ngừng dùng" trước
    const d0 = await prisma.department.create({ data: { code: "TAM0", name: "Phòng tạm 0", blockId: b.id } });
    await deleteOrgItem(owner, "department", d0.id);
    await deleteOrgItem(owner, "department", d.id);
    expect(await deleteOrgItem(owner, "block", b.id)).toMatchObject({ kept: false });
    expect(await prisma.block.count({ where: { code: "TAM" } })).toBe(0);
    // Phòng ban còn người đang làm → chặn (chuyển người đi trước)
    const e = await expectCode(deleteOrgItem(owner, "department", f.dB.id), "VALIDATION");
    expect((e as Error).message).toMatch(/Còn \d+ người/);
    await expectCode(deleteOrgItem(await actorOf(f.tpA), "department", f.dB.id), "FORBIDDEN");
    expect(await prisma.auditLog.count({ where: { action: "org.deleted" } })).toBe(3);
  });
});

describe("Xoá cụm sau khi xoá tài khoản", () => {
  it("cụm còn người đang làm → chặn; xoá tài khoản đó xong → xoá sạch cụm (gỡ KPI, tuyến duyệt theo cụm)", async () => {
    const f = await buildFixture({ open: false });
    const { bulkAccounts } = await import("@/server/services/accounts");
    const s2 = await prisma.site.create({ data: { code: "CT-X", name: "Cụm thử", locationId: f.site.locationId } });
    const u = await prisma.user.create({ data: { code: "X1", fullName: "Người thử", email: "x1@demo.vn", positionId: f.emp.positionId, gradeId: f.emp.gradeId, departmentId: f.emp.departmentId, locationId: f.site.locationId, siteId: s2.id } });
    await expectCode(deleteOrgItem(f.adminA, "site", s2.id), "VALIDATION");
    await bulkAccounts(f.adminA, { action: "delete", ids: [u.id], reason: "thử" });
    await deleteOrgItem(f.adminA, "site", s2.id);
    expect(await prisma.site.count({ where: { id: s2.id } })).toBe(0);
  });
});

describe("Xoá sạch chức vụ / phòng ban: gỡ tham chiếu trong cấu hình", () => {
  it("chức vụ không còn người: gỡ khỏi bộ tiêu chí (appliesTo), phân quyền, đối tượng đợt rồi xoá", async () => {
    const f = await buildFixture({ open: false });
    const pos = await prisma.position.create({ data: { code: "TAMCV", name: "Chức vụ tạm" } });
    const v = await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: f.vI } });
    const ap = v.appliesTo as { positionIds?: string[] };
    await prisma.criteriaVersion.update({ where: { id: v.id }, data: { appliesTo: { ...ap, positionIds: [...(ap.positionIds ?? []), pos.id] } } });
    await prisma.accessPolicy.upsert({ where: { key: "BKS" }, create: { key: "BKS", gradeIds: [], positionIds: [pos.id] }, update: { positionIds: [pos.id] } });
    await prisma.period.update({ where: { id: f.period.id }, data: { audience: { positionIds: [pos.id, f.emp.positionId], departmentIds: [f.dA.id] } } });
    await deleteOrgItem(f.adminA, "position", pos.id);
    expect(await prisma.position.count({ where: { id: pos.id } })).toBe(0);
    expect(JSON.stringify((await prisma.criteriaVersion.findUniqueOrThrow({ where: { id: v.id } })).appliesTo)).not.toContain(pos.id);
    expect((await prisma.accessPolicy.findUniqueOrThrow({ where: { key: "BKS" } })).positionIds).toEqual([]);
    const aud = (await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).audience as { positionIds: string[]; departmentIds: string[] };
    expect(aud.positionIds).toEqual([f.emp.positionId]);
    // phòng ban không còn người: gỡ khỏi đối tượng đợt
    const d = await prisma.department.create({ data: { code: "TAMPB", name: "Phòng tạm", blockId: f.block.id } });
    await prisma.period.update({ where: { id: f.period.id }, data: { audience: { departmentIds: [d.id, f.dA.id] } } });
    await deleteOrgItem(f.adminA, "department", d.id);
    expect(((await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).audience as { departmentIds: string[] }).departmentIds).toEqual([f.dA.id]);
  });
});
