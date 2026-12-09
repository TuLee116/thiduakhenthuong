import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveBchSetup, savePositionTitles } from "@/server/services/bch-kpi";
import { bchSummary, finalizeBch, getBchView, listBchSheets, myBchTasks, reopenBch, returnBch, saveBchSheet, submitBch } from "@/server/services/bch-kpi-sheets";
import { BCH_KPI_B4 } from "@/server/kpi/bch-kpi-b4";
import { savePolicy } from "@/server/services/access";
import { followUp } from "@/server/services/followup";
import { actorOf, buildFixture, expectCode } from "./helpers";

/** CHT (cấp quản lý cụm) ở Công trình A, người đánh giá cấp 1 = TP A, BKS duyệt = viewer */
async function opened() {
  const f = await buildFixture({ open: false });
  const tpl = await prisma.bchKpiTemplate.findUniqueOrThrow({ where: { code: "B4" } });
  const pos = await prisma.position.create({ data: { code: "CHT", name: "Chỉ huy trưởng (hiện trường)" } });
  await prisma.user.update({ where: { id: f.cht.id }, data: { positionId: pos.id } });
  await savePositionTitles(f.adminA, [{ positionId: pos.id, titleNo: 4 }]);
  await saveBchSetup(f.adminA, f.period.id, { templateId: tpl.id, assignments: [{ userId: f.cht.id, titleNo: 4, siteId: f.site.id, assessorId: f.tpA.id, reviewerId: f.viewer.id }] });
  await openPeriod(f.adminA, f.period.id);
  const sheet = await prisma.bchKpiSheet.findFirstOrThrow({ where: { periodId: f.period.id } });
  return { f, sheet, l1: await actorOf(f.tpA), bks: await actorOf(f.viewer), subject: await actorOf(f.cht), other: await actorOf(f.emp) };
}
const t4 = BCH_KPI_B4.titles.find((t) => t.no === 4)!;
const fullInput = () => ({
  values: Object.fromEntries(t4.criteria.map((c) => [String(c.no), c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0])),
  notes: Object.fromEntries(t4.criteria.map((c) => [String(c.no), "Không phát sinh / có văn bản"])),
});

describe("Phiếu KPI cá nhân BCH — cấp 1 → BKS duyệt", () => {
  it("nhập → gửi (thiếu thì chặn) → BKS sửa ô, ghi ĐKKC → duyệt; điểm A, số ô điều chỉnh; quyền xem", async () => {
    const { f, sheet, l1, bks, subject, other } = await opened();
    expect((await myBchTasks(l1)).length).toBe(1);
    // Đôn đốc: phiếu BCH đang ở cấp 1
    await savePolicy(f.adminA, "BKS", { gradeIds: [f.grade.id], positionIds: [] });
    const fu = await followUp(await actorOf(f.gd), f.period.id);
    expect(fu.bch?.map((x) => [x.step, x.holder])).toEqual([["Cấp 1 chấm", f.tpA.fullName]]);
    await expectCode(getBchView(other, sheet.id), "FORBIDDEN");
    await expectCode(getBchView(subject, sheet.id), "FORBIDDEN"); // người được đánh giá chỉ xem sau khi duyệt
    await expectCode(saveBchSheet(bks, sheet.id, 1, fullInput()), "FORBIDDEN"); // chưa tới lượt BKS
    let v = (await saveBchSheet(l1, sheet.id, 1, { ...fullInput(), values: {} })).version;
    await expectCode(submitBch(l1, sheet.id, v), "VALIDATION");
    v = (await saveBchSheet(l1, sheet.id, v, fullInput())).version;
    await submitBch(l1, sheet.id, v);
    let view = await getBchView(bks, sheet.id);
    expect(view.status).toBe("IN_REVIEW");
    expect(view.stages[1].input?.values).toEqual(fullInput().values); // BKS nhận sẵn số liệu cấp 1
    const c = t4.criteria.find((x) => x.method === "COUNT")!;
    const input = { ...fullInput(), values: { ...fullInput().values, [c.no]: (c.norm as number) + 1 }, bksNotes: { [c.no]: "Theo BB kiểm tra 05/11" } };
    v = (await saveBchSheet(bks, sheet.id, view.version, input, { III: true })).version;
    await finalizeBch(bks, sheet.id, v);
    view = await getBchView(subject, sheet.id); // đã duyệt → người được đánh giá xem được
    expect(view.status).toBe("FINALIZED");
    expect(view.changed).toEqual([String(c.no)]);
    expect(view.stages[1].result!.cap).toBe(74); // vi phạm ĐKKC Tiến độ → tối đa 74
    expect(view.stages[1].result!.a).toBeLessThanOrEqual(74);
    expect(view.award!.text).toBe("KHÔNG XÉT – vi phạm ĐKKC");
    expect(await myBchTasks(bks)).toEqual([]);
    expect((await listBchSheets(subject)).length).toBe(1);
  });

  it("trả lại về cấp 1 (bắt buộc lý do); quản trị mở lại; xét thi đua theo xếp loại KPI cụm của đợt", async () => {
    const { f, sheet, l1, bks } = await opened();
    const v = (await saveBchSheet(l1, sheet.id, 1, fullInput())).version;
    await submitBch(l1, sheet.id, v);
    await expectCode(returnBch(bks, sheet.id, v + 1, " "), "VALIDATION");
    await returnBch(bks, sheet.id, v + 1, "Bổ sung văn bản tiêu chí 1");
    let view = await getBchView(l1, sheet.id);
    expect([view.status, view.returnReason]).toEqual(["RETURNED", "Bổ sung văn bản tiêu chí 1"]);
    await submitBch(l1, sheet.id, view.version);
    view = await getBchView(bks, sheet.id);
    await finalizeBch(bks, sheet.id, view.version);
    view = await getBchView(f.adminA, sheet.id);
    expect(view.award!.text).toBe("CHƯA XÉT – chưa có xếp loại cụm"); // cấp quản lý cụm, chưa có kết quả KPI cụm
    // Phiếu KPI cụm của chính cụm trong đợt: chưa chốt → vẫn chưa xét; BLĐ chốt "Cần cải thiện" → không xét
    const cfgV8 = (await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V8" } })).config;
    const ss = await prisma.siteKpiSheet.create({ data: { periodId: f.period.id, siteId: f.site.id, config: cfgV8 as object, preparerId: f.cht.id, checkerId: f.viewer.id, finalizerId: f.gd.id, snapshot: { code: "CT-A", name: "Công trình A", location: "MT" } } });
    await prisma.siteKpiEntry.create({ data: { sheetId: ss.id, stage: 2, input: { contractCount: null, contractValue: null, plan: null, actualSL: null, slCum: null, penalty: null, unresolved: null, iv1a: null, values: {} } } });
    expect((await getBchView(f.adminA, sheet.id)).award!.text).toBe("CHƯA XÉT – chưa có xếp loại cụm");
    await prisma.siteKpiSheet.update({ where: { id: ss.id }, data: { status: "FINALIZED" } });
    view = await getBchView(f.adminA, sheet.id);
    expect(view.cluster).toMatchObject({ classification: "Cần cải thiện", official: true });
    expect(view.award!.text).toBe("KHÔNG XÉT – cụm Cần cải thiện");
    await expectCode(reopenBch(l1, sheet.id, view.version, "x"), "FORBIDDEN");
    await reopenBch(f.adminA, sheet.id, view.version, "Sai số liệu");
    expect((await getBchView(bks, sheet.id)).status).toBe("IN_REVIEW");
    const s = await bchSummary(f.adminA, f.period.id);
    expect(s.rows[0]).toMatchObject({ titleNo: 4, rank: 1 });
    await expectCode(bchSummary(l1, f.period.id), "FORBIDDEN");
  });
});
