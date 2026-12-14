/** Quản trị tự sửa mẫu KPI cụm / Khối bằng Excel: tải ra → sửa → xem trước thay đổi → ghi phiên bản mới (không sửa đè) */
import ExcelJS from "exceljs";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { commitTemplate, exportTemplate, getTemplateConfig, previewTemplate, saveTemplateDirect } from "@/server/services/kpi-template-excel";
import { buildFixture, expectCode } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => {
  f = await buildFixture({ open: false });
  // Mẫu do test tạo (…-R2, -R3) không bị xóa khi dựng lại dữ liệu → dọn để mỗi test độc lập
  await prisma.period.updateMany({ data: { blockKpiTemplateId: null, siteKpiTemplateId: null } });
  await prisma.blockKpiTemplate.deleteMany({ where: { code: { contains: "-R" } } });
  await prisma.siteKpiTemplate.deleteMany({ where: { code: { contains: "-R" } } });
  await prisma.blockKpiTemplate.updateMany({ where: { code: "PB7-V04" }, data: { active: true } });
});

async function edit(buf: Buffer, sheet: string, fn: (ws: ExcelJS.Worksheet) => void) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buf as unknown as ArrayBuffer);
  fn(wb.getWorksheet(sheet)!);
  return Buffer.from(await wb.xlsx.writeBuffer());
}
const findRow = (ws: ExcelJS.Worksheet, pred: (r: ExcelJS.Row) => boolean) => { let hit = 0; ws.eachRow((r, i) => { if (!hit && i > 1 && pred(r)) hit = i; }); return hit; };

describe("Mẫu KPI sửa bằng Excel", () => {
  it("KPI Khối: tải ra rồi tải lại không đổi gì → hợp lệ, 0 thay đổi; sửa định mức + thêm tiêu chí → liệt kê đúng, ghi bản mới", async () => {
    const base = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V04" } });
    await prisma.period.update({ where: { id: f.period.id }, data: { blockKpiTemplateId: base.id } });
    const { buf } = await exportTemplate(f.adminA, "block", base.id);
    const same = await previewTemplate(f.adminA, "block", base.id, buf);
    expect(same.issues.filter((i) => i.severity === "error")).toEqual([]);
    expect(same.changes).toEqual([]);
    await expectCode(commitTemplate(f.adminA, "block", base.id, buf, { name: "Không đổi", replace: false }), "VALIDATION");

    // BKS 2.2: tối đa 3 → 2 lần; giảm 2.3 từ 10 xuống 5 và thêm tiêu chí 2.9 (5 điểm, phần 2)
    const changed = await edit(buf, "Tiêu chí", (ws) => {
      const r22 = findRow(ws, (r) => r.getCell(1).value === "BKS" && r.getCell(2).value === "2.2");
      ws.getCell(r22, 8).value = 2;
      const r23 = findRow(ws, (r) => r.getCell(1).value === "BKS" && r.getCell(2).value === "2.3");
      ws.getCell(r23, 9).value = 5;
      ws.addRow(["BKS", "2.9", 2, "HQ", "Tiêu chí mới theo Hội đồng", "Lần", "Tối đa 1 lần/năm", 1, 5, "BT", "Không", "Tối đa 1 lần", "Nhập số lần"]);
    });
    const p = await previewTemplate(f.adminA, "block", base.id, changed);
    expect(p.ok).toBe(true);
    expect(p.changes).toContain("BKS · 2.2 – định mức tính: 3 → 2");
    expect(p.changes).toContain("BKS · 2.3 – trọng số: 10 → 5");
    expect(p.changes).toContain("BKS · THÊM tiêu chí 2.9");
    const r = await commitTemplate(f.adminA, "block", base.id, changed, { name: "V04 – theo Hội đồng", replace: true });
    expect(r.code).toBe("PB7-V04-R2");
    expect(r.moved).toBe(1);
    const nt = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V04-R2" } });
    expect((await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { id: base.id } })).active).toBe(false);
    expect((await prisma.period.findUniqueOrThrow({ where: { id: f.period.id } })).blockKpiTemplateId).toBe(nt.id);
    const cfg = nt.config as { name: string; units: { blockCode: string; criteria: { code: string; norm: number | null }[] }[] };
    expect(cfg.name).toBe("V04 – theo Hội đồng");
    const bks = cfg.units.find((u) => u.blockCode === "BKS")!;
    expect(bks.criteria.find((c) => c.code === "2.2")!.norm).toBe(2);
    expect(bks.criteria.map((c) => c.code)).toContain("2.9");
  });

  it("KPI Khối: sai tổng trọng số / thiếu định mức → báo lỗi, không ghi", async () => {
    const base = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V04" } });
    const { buf } = await exportTemplate(f.adminA, "block", base.id);
    const bad = await edit(buf, "Tiêu chí", (ws) => {
      const r = findRow(ws, (x) => x.getCell(1).value === "KTKH" && x.getCell(2).value === "2.4");
      ws.getCell(r, 9).value = 6; ws.getCell(r, 8).value = null;
    });
    const p = await previewTemplate(f.adminA, "block", base.id, bad);
    expect(p.ok).toBe(false);
    expect(p.issues.map((i) => i.message).join("\n")).toMatch(/tổng trọng số tiêu chí phải bằng 100 \(đang 101\)/);
    expect(p.issues.map((i) => i.message).join("\n")).toMatch(/2\.4 \(BT\): thiếu định mức/);
    await expectCode(commitTemplate(f.adminA, "block", base.id, bad, { name: "Lỗi", replace: false }), "VALIDATION");
  });

  it("KPI cụm: sửa hạn mức + điểm chuẩn trong nhóm, mục tiêu ghi 92 hiểu là 92%", async () => {
    const base = await prisma.siteKpiTemplate.findFirstOrThrow({ where: { active: true }, orderBy: { createdAt: "desc" } });
    await prisma.siteKpiTemplate.update({ where: { id: base.id }, data: { active: true } });
    const { buf } = await exportTemplate(f.adminA, "site", base.id);
    expect((await previewTemplate(f.adminA, "site", base.id, buf)).changes).toEqual([]);
    const changed = await edit(buf, "Tiêu chí TC3", (ws) => {
      const tl = findRow(ws, (r) => r.getCell(6).value === "TL");
      ws.getCell(tl, 7).value = 92;
      const hm = findRow(ws, (r) => r.getCell(6).value === "HM");
      ws.getCell(hm, 7).value = 5;
    });
    const p = await previewTemplate(f.adminA, "site", base.id, changed);
    expect(p.ok).toBe(true);
    expect(p.issues.some((i) => i.severity === "warning" && /hiểu là 92%/.test(i.message))).toBe(true);
    expect(p.changes.some((c) => /mục tiêu\/hạn mức: .* → 0\.92/.test(c))).toBe(true);
    expect(p.changes.some((c) => /mục tiêu\/hạn mức: .* → 5$/.test(c))).toBe(true);
    // Điểm chuẩn nhóm lệch → lỗi
    const bad = await edit(buf, "Tiêu chí TC3", (ws) => { ws.getCell(2, 8).value = Number(ws.getCell(2, 8).value) + 1; });
    expect((await previewTemplate(f.adminA, "site", base.id, bad)).ok).toBe(false);
    const r = await commitTemplate(f.adminA, "site", base.id, changed, { name: "Cụm – theo Hội đồng", replace: false });
    expect(r.code).toMatch(/-R2$/);
    expect((await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { id: base.id } })).active).toBe(true);
  });

  it("mọi mẫu hiện có: tải ra rồi tải lại → hợp lệ, không thay đổi (kể cả v03 có điều kiện khống chế)", async () => {
    for (const t of await prisma.blockKpiTemplate.findMany()) {
      const p = await previewTemplate(f.adminA, "block", t.id, (await exportTemplate(f.adminA, "block", t.id)).buf);
      expect([t.code, p.issues.filter((i) => i.severity === "error"), p.changes]).toEqual([t.code, [], []]);
    }
    for (const t of await prisma.siteKpiTemplate.findMany()) {
      const p = await previewTemplate(f.adminA, "site", t.id, (await exportTemplate(f.adminA, "site", t.id)).buf);
      expect([t.code, p.issues.filter((i) => i.severity === "error"), p.changes]).toEqual([t.code, [], []]);
    }
  });

  it("không phải quản trị → bị chặn", async () => {
    const base = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V04" } });
    const { actorOf } = await import("./helpers");
    await expectCode(exportTemplate(await actorOf(f.tpA), "block", base.id), "FORBIDDEN");
  });

  it("Sửa trực tiếp: không đổi → 0 thay đổi; sửa hạn mức + thêm tiêu chí → hợp lệ, lưu bản mới; sai tổng điểm → lỗi", async () => {
    const base = await prisma.siteKpiTemplate.findFirstOrThrow({ where: { code: "V8" } });
    const t = await getTemplateConfig(f.adminA, "site", base.id);
    const same = await saveTemplateDirect(f.adminA, "site", base.id, t.config, { name: "", replace: false, dryRun: true });
    expect(same).toMatchObject({ ok: true, changes: [] });

    const cfg = structuredClone(t.config) as typeof t.config & { criteria: { code: string; target: number; maxScore: number; group: string }[] };
    const i2 = cfg.criteria.find((x) => x.code === "I.2")!;
    i2.target = 2;
    const bad = await saveTemplateDirect(f.adminA, "site", base.id, { ...cfg, weights: { tc1: 40, tc2: 10, tc3: 60 } }, { name: "", replace: false, dryRun: true });
    expect((bad as { ok: boolean }).ok).toBe(false);
    const ok = await saveTemplateDirect(f.adminA, "site", base.id, cfg, { name: "", replace: false, dryRun: true });
    expect((ok as { ok: boolean }).ok).toBe(true);
    expect((ok as { changes: string[] }).changes.join("\n")).toContain("I.2 – mục tiêu/hạn mức: 3 → 2");
    const saved = await saveTemplateDirect(f.adminA, "site", base.id, cfg, { name: "V8 – sửa trực tiếp", replace: false, dryRun: false });
    expect((saved as { code: string }).code).toBe("V8-R2");
    await expectCode(saveTemplateDirect(f.adminA, "site", base.id, cfg, { name: "Lần 2", replace: false, dryRun: false }).then(async () => {
      // lưu lại cùng nội dung so với bản gốc V8 vẫn là thay đổi hợp lệ → tạo R3; không đổi gì thì báo lỗi
      const r3 = await prisma.siteKpiTemplate.findFirstOrThrow({ where: { code: "V8-R3" } });
      const c3 = await getTemplateConfig(f.adminA, "site", r3.id);
      return saveTemplateDirect(f.adminA, "site", r3.id, c3.config, { name: "Không đổi", replace: false, dryRun: false });
    }), "VALIDATION");
  });
});
