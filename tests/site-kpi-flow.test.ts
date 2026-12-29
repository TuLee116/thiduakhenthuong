import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveSiteKpiSetup } from "@/server/services/site-kpi";
import { approveSheet, finalizeSheet, getSheetView, listSheets, myKpiSheetTasks, periodSummary, reopenSheet, returnSheet, saveSheet, submitSheet } from "@/server/services/site-kpi-sheets";
import type { SiteKpiInput } from "@/server/kpi/site-kpi";
import { actorOf, buildFixture, expectCode, withPdf } from "./helpers";

const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/kpi-cum-v8-v02.json"), "utf8"));
const inputOf = (k: number, st: "BCH" | "BKS" | "BLD"): SiteKpiInput => {
  const c = fx.clusters[k], s = c.stages[st];
  return { contractCount: c.info.contractCount, contractValue: c.info.contractValue, plan: c.info.plan, actualSL: s.actualSL, slCum: s.slCum, penalty: s.penalty, unresolved: s.unresolved, iv1a: s.iv1a,
    values: Object.fromEntries(Object.entries(s.tc3 as Record<string, number | string>).map(([k2, v]) => [k2, v === "N/A" ? "NA" : (v as number)])) };
};

async function opened() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } });
  await saveSiteKpiSetup(f.adminA, f.period.id, { templateId: tpl.id });
  await openPeriod(f.adminA, f.period.id);
  const sheet = await prisma.siteKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
  return { f, sheet, bch: await actorOf(f.cht), bks: await actorOf(f.viewer), bld: await actorOf(f.gd), other: await actorOf(f.emp) };
}

describe("Phiếu KPI cụm — luồng BCH → BKS → BLĐ", () => {
  it("nhập đủ → gửi → BKS sửa 1 ô → xác nhận → BLĐ chốt; điểm & số ô điều chỉnh khớp file mẫu CT01", async () => {
    const { sheet, bch, bks, bld, other } = await opened();
    expect((await myKpiSheetTasks(bch)).length).toBe(1);
    await expectCode(getSheetView(other, sheet.id), "FORBIDDEN");
    await expectCode(saveSheet(bks, sheet.id, 1, inputOf(0, "BKS")), "FORBIDDEN"); // chưa tới lượt BKS
    // Gửi khi chưa nhập đủ → báo thiếu
    let v = (await saveSheet(bch, sheet.id, 1, { ...inputOf(0, "BCH"), values: {} })).version;
    await expectCode(submitSheet(bch, sheet.id, v), "VALIDATION");
    v = (await saveSheet(bch, sheet.id, v, inputOf(0, "BCH"))).version;
    await expect(submitSheet(bch, sheet.id, v)).rejects.toThrow(/Chưa có tài liệu đính kèm/); // đủ số liệu nhưng thiếu PDF
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, v);
    let view = await getSheetView(bks, sheet.id);
    expect(view.status).toBe("IN_REVIEW");
    expect(view.stages[1].input).toEqual(inputOf(0, "BCH")); // BKS nhận sẵn số liệu BCH
    v = (await saveSheet(bks, sheet.id, view.version, inputOf(0, "BKS"))).version;
    await approveSheet(bks, sheet.id, v);
    view = await getSheetView(bld, sheet.id);
    expect(view.status).toBe("PENDING_FINAL");
    await finalizeSheet(bld, sheet.id, view.version);
    view = await getSheetView(bld, sheet.id);
    expect(view.status).toBe("FINALIZED");
    expect(view.changes.map((c) => c.count)).toEqual([1, 0]); // BKS sửa 1 ô (I.4), BLĐ giữ nguyên
    expect(view.changes[0].cells).toEqual(["I.4"]);
    expect(view.stages.map((s) => s.result?.aTemp)).toEqual(fx.clusters[0].expectedTemp.aTmp);
    expect(await myKpiSheetTasks(bld)).toEqual([]);
  });

  it("trả lại: BKS → BCH (gửi lại được), BLĐ → BKS; quản trị mở lại phiếu đã chốt; tổng hợp chỉ cho người được xem", async () => {
    const { f, sheet, bch, bks, bld } = await opened();
    const v = (await saveSheet(bch, sheet.id, 1, inputOf(0, "BCH"))).version;
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, v);
    await expectCode(returnSheet(bks, sheet.id, v + 1, " "), "VALIDATION");
    await returnSheet(bks, sheet.id, v + 1, "Bổ sung chứng từ I.4");
    let view = await getSheetView(bch, sheet.id);
    expect([view.status, view.returnReason, view.access.canSubmit]).toEqual(["RETURNED", "Bổ sung chứng từ I.4", true]);
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, view.version);
    view = await getSheetView(bks, sheet.id);
    await approveSheet(bks, sheet.id, view.version);
    view = await getSheetView(bld, sheet.id);
    await returnSheet(bld, sheet.id, view.version, "Đối chiếu lại TC2");
    expect((await getSheetView(bks, sheet.id)).status).toBe("IN_REVIEW");
    view = await getSheetView(bks, sheet.id);
    await approveSheet(bks, sheet.id, view.version);
    view = await getSheetView(bld, sheet.id);
    await finalizeSheet(bld, sheet.id, view.version);
    view = await getSheetView(f.adminA, sheet.id);
    await expectCode(reopenSheet(bch, sheet.id, view.version, "x"), "FORBIDDEN");
    await reopenSheet(f.adminA, sheet.id, view.version, "Sai số liệu");
    expect((await getSheetView(bld, sheet.id)).status).toBe("PENDING_FINAL");
    expect(await prisma.auditLog.count({ where: { entityType: "SiteKpiSheet", entityId: sheet.id } })).toBe(8); // gửi, trả, gửi, xác nhận, trả, xác nhận, chốt, mở lại
    // Danh sách & tổng hợp
    expect((await listSheets(bch)).length).toBe(1);
    expect((await listSheets(await actorOf(f.emp))).length).toBe(0);
    expect((await periodSummary(bch, f.period.id))!.rows.map((r) => r.siteId)).toEqual([f.site.id]); // đại diện: cụm của mình
    await expectCode(periodSummary(await actorOf(f.empB), f.period.id), "FORBIDDEN");
    const sum = await periodSummary(f.adminA, f.period.id);
    expect(sum?.rows.length).toBe(1);
    expect(sum?.official).toBe(false);
  });
});

describe("KPI cụm — diễn biến qua các đợt", () => {
  it("2 đợt cùng cụm: hiện điểm A từng đợt, chênh lệch so với đợt trước; chỉ người được xem tổng hợp", async () => {
    const { f, sheet, bch, bks, bld } = await opened();
    const { siteKpiHistory } = await import("@/server/services/site-kpi-sheets");
    // Đợt 1 (cũ hơn): đã chốt theo số liệu CT01
    let v = (await saveSheet(bch, sheet.id, 1, inputOf(0, "BCH"))).version;
    await withPdf("SITE_KPI", sheet.id, (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).periodId);
    await submitSheet(bch, sheet.id, v);
    v = (await saveSheet(bks, sheet.id, v + 1, inputOf(0, "BKS"))).version;
    await approveSheet(bks, sheet.id, v);
    await finalizeSheet(bld, sheet.id, v + 1);
    const old = await prisma.period.update({ where: { id: f.period.id }, data: { startDate: new Date("2025-01-01") } });
    // Đợt 2 (mới): sao chép phiếu, chỉ có cột BCH với số liệu cụm khác (CT05) → tạm tính
    const p2 = await prisma.period.create({ data: { code: "D2", name: "Đợt 2", startDate: new Date("2026-01-01"), endDate: old.endDate, submitDeadline: old.submitDeadline, status: "OPEN" } });
    const s1 = await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } });
    const { id: _id, createdAt: _c, updatedAt: _u, target: _t, ...rest } = s1; // eslint-disable-line @typescript-eslint/no-unused-vars
    const s2 = await prisma.siteKpiSheet.create({ data: { ...rest, periodId: p2.id, status: "DRAFT", stage: 0, config: rest.config as object, snapshot: rest.snapshot as object } });
    await prisma.siteKpiEntry.create({ data: { sheetId: s2.id, stage: 0, input: inputOf(4, "BCH") as object } });

    await expectCode(siteKpiHistory(await actorOf(f.empB)), "FORBIDDEN");
    const h = await siteKpiHistory(bks);
    expect(h.periods.map((p) => p.name)).toEqual(["Đợt 2", old.name]);
    const row = h.rows.find((r) => r.siteId === f.site.id)!;
    expect(row.cells.map((c) => c?.official)).toEqual([false, true]);
    const [a2, a1] = row.cells.map((c) => c!.a!);
    expect(row.delta).toBe(Math.round((a2 - a1) * 10) / 10);
  });

  it("N/A chỉ BKS / Lãnh đạo ghi: BCH ghi N/A bị bỏ và phải nhập; BKS ghi N/A được, giữ lại khi BCH gửi lại", async () => {
    const { sheet, bch, bks } = await opened();
    const na = (sheet.config as unknown as { criteria: { code: string; allowNa: boolean }[] }).criteria.find((c) => c.allowNa)!.code;
    const base = inputOf(0, "BCH"), own = { ...base, values: { ...base.values, ...Object.fromEntries(Object.entries(base.values).filter(([, x]) => x === "NA").map(([k]) => [k, 0])), [na]: 1 } };
    const ver = async () => (await prisma.siteKpiSheet.findUniqueOrThrow({ where: { id: sheet.id } })).version;
    const val = async (stage: number) => ((await prisma.siteKpiEntry.findUniqueOrThrow({ where: { sheetId_stage: { sheetId: sheet.id, stage } } })).input as { values: Record<string, unknown> }).values[na];
    await withPdf("SITE_KPI", sheet.id, sheet.periodId);
    await saveSheet(bch, sheet.id, await ver(), { ...own, values: { ...own.values, [na]: "NA" } });
    expect(await val(0)).toBeNull();
    await expectCode(submitSheet(bch, sheet.id, await ver()), "VALIDATION");
    await saveSheet(bch, sheet.id, await ver(), own);
    await submitSheet(bch, sheet.id, await ver());
    await saveSheet(bks, sheet.id, await ver(), { ...own, values: { ...own.values, [na]: "NA" } });
    await returnSheet(bks, sheet.id, await ver(), "Bổ sung");
    await submitSheet(bch, sheet.id, await ver());
    expect([await val(0), await val(1)]).toEqual([1, "NA"]);
  });
});
