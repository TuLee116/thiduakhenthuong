/** KPI 7 Khối V08 — đối chiếu máy tính điểm với file V08 điền bộ số thử (LibreOffice tính lại từng ô) */
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { blockKpiConfigSchema, computeBlock, voteRatio, type BlockKpiInput } from "@/server/kpi/block-kpi";
import { BLOCK_KPI_PB7_V08 } from "@/server/kpi/block-kpi-pb7-v08";

type U = { key: string; values: Record<string, number | string>; exp: { tc1: number | string; tc2: number | string; tc3: number | string; total: number; result: string; items: Record<string, number | string> } };
const FX: { votes: [number, number][]; plans: Record<string, number>; units: U[] } = JSON.parse(readFileSync(join(__dirname, "fixtures/block-kpi-v08.json"), "utf8"));
const cfg = blockKpiConfigSchema.parse(BLOCK_KPI_PB7_V08);
const na = (x: unknown) => (x === "Không áp dụng" ? "NA" : x);
const points = FX.votes.map(([xs, tot]) => voteRatio({ xs, tot, total: xs + tot }, cfg.params) as number);

describe("KPI 7 Khối V08 — khớp file V08 (bộ số thử)", () => {
  it("7 Khối, mỗi Khối tổng điểm tối đa 100 (TC01 20 · TC02 30 · TC03 50)", () => {
    expect(cfg.units.length).toBe(7);
    for (const u of cfg.units) expect([u.key, [1, 2, 3].map((p) => u.criteria.filter((c) => c.part === p).reduce((a, c) => a + c.weight, 0))]).toEqual([u.key, [20, 30, 50]]);
  });
  FX.units.forEach((x, i) => it(`${x.key}`, () => {
    const unit = cfg.units.find((u) => u.key === x.key)!;
    const bc = unit.criteria.find((c) => c.method === "BC")!;
    const values: BlockKpiInput["values"] = {};
    for (const [k, v] of Object.entries(x.values)) if (k !== "1a" && k !== "1b") values[k] = v === "Không áp dụng" ? "N/A" : (v as number);
    values[bc.code] = points[i];
    const inp: BlockKpiInput = { values, notes: {}, dkkc: {}, gang: unit.criteria[0].method === "KT1" ? (x.values["1a"] as number) : null, kht: unit.criteria[0].method === "KHT" ? { a: x.values["1a"] as number, b: x.values["1b"] as number } : null };
    const plan = FX.plans[x.key] ?? null;
    const r = computeBlock(cfg, unit, inp, plan, { votePoints: points });
    for (const [code, v] of Object.entries(x.exp.items)) if (code !== "1a" && code !== "1b") expect([code, r.items[code]]).toEqual([code, na(v)]);
    expect([r.parts[1], r.parts[2], r.parts[3], r.total, r.result]).toEqual([na(x.exp.tc1), na(x.exp.tc2), na(x.exp.tc3), x.exp.total, x.exp.result]);
  }));
});

import { prisma } from "@/lib/db";
import { openPeriod } from "@/server/services/periods";
import { saveUnitReps } from "@/server/services/org";
import { saveBlockKpiSetup } from "@/server/services/block-kpi";
import { blockSummary, forwardBlock, getBlockView, saveBlockSheet, submitBlock } from "@/server/services/block-kpi-sheets";
import { actorOf, buildFixture } from "./helpers";

describe("Phiếu KPI Khối V08 — luồng Cấp 1 → Cấp 2 → Cấp 3 giữ nguyên; Tiêu chí 02 xếp hạng điểm phiếu giữa các Khối", () => {
  it("BKS nhập số phiếu 2 Khối → xếp hạng 1 / 2 → 30 / 25 điểm; tổng hợp dùng xếp hạng", async () => {
    const f = await buildFixture({ open: false });
    const ktkh = await prisma.block.create({ data: { code: "KTKH", name: "Khối Kinh tế - Kế hoạch" } });
    const tckt = await prisma.block.create({ data: { code: "TCKT", name: "Khối Tài chính - Kế toán" } });
    await saveUnitReps(f.adminA, "BLOCK", ktkh.id, [f.tpA.id]);
    await saveUnitReps(f.adminA, "BLOCK", tckt.id, [f.tpB.id]);
    const tpl = await prisma.blockKpiTemplate.findUniqueOrThrow({ where: { code: "PB7-V08" } });
    await saveBlockKpiSetup(f.adminA, f.period.id, { templateId: tpl.id, plans: { KTKH: 1200 } });
    await openPeriod(f.adminA, f.period.id);
    const bks = await actorOf(f.viewer);
    const go = async (blockId: string, rep: typeof f.tpA, votes: { xs: number; tot: number; total: number }) => {
      const s = await prisma.blockKpiSheet.findFirstOrThrow({ where: { blockId } });
      const unit = cfg.units.find((u) => u.blockCode === (blockId === ktkh.id ? "KTKH" : "TCKT"))!;
      const values = Object.fromEntries(unit.criteria.filter((c) => c.method !== "BC").map((c) => [c.code, c.method === "KH" ? 1200 : c.method === "TN" || c.method === "BT" || c.method === "D2" ? 0 : 1]));
      const a = await actorOf(rep);
      let v = (await saveBlockSheet(a, s.id, s.version, { values, notes: {}, dkkc: {} })).version;
      await submitBlock(a, s.id, v);
      const view = await getBlockView(bks, s.id);
      v = (await saveBlockSheet(bks, s.id, view.version, { ...view.stages[1].input!, votes })).version;
      await forwardBlock(bks, s.id, v);
      return s.id;
    };
    const a = await go(ktkh.id, f.tpA, { xs: 10, tot: 5, total: 20 }); // 14 điểm phiếu
    const b = await go(tckt.id, f.tpB, { xs: 12, tot: 0, total: 20 }); // 12 điểm phiếu
    const va = await getBlockView(bks, a), vb = await getBlockView(bks, b);
    expect([va.stages[1].result?.voteRank, va.stages[1].result?.parts[2], vb.stages[1].result?.voteRank, vb.stages[1].result?.parts[2]]).toEqual([1, 30, 2, 25]);
    expect([va.stages[1].result?.total, va.stages[1].result?.result]).toEqual([100, "Xuất sắc"]);
    const sum = await blockSummary(bks, f.period.id);
    expect(sum.rows.map((r) => [r.snapshot.code, r.total])).toEqual([["KTKH", 100], ["TCKT", 95]]);
  });
});
