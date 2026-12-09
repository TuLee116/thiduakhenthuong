import { describe, expect, it } from "vitest";
import fs from "fs";
import path from "path";
import { awardBch, bchChanged, bchConfigSchema, computeBch, type BchInput, type BchValue } from "@/server/kpi/bch-kpi";
import { BCH_KPI_B4 as cfg } from "@/server/kpi/bch-kpi-b4";

/** 33 phiếu mẫu + kết quả lấy nguyên từ file KPI_ca_nhan_BCH_B4_v04.xlsx (ẩn danh) */
type Item = { no: number; l1: BchValue; note: boolean; bks: BchValue; scoreL1: number | string; scoreBks: number | string; subL1?: number | null; subBks?: number | null };
type Sheet = { no: number; projects: number | null; items: Item[]; groups: Record<string, [number | string, number | string]>; total: [number, number]; a: [number, number]; cls: [string, string];
  award: [string, string]; changed: number; dkkc: Record<string, boolean>; clusterClass: string | null };
const fx = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures/kpi-bch-b4.json"), "utf8")) as { sheets: Sheet[] };
const val = (v: BchValue) => (v === "" ? null : v);
const score = (v: number | string) => (v === "N/A" ? "NA" : v);
const input = (s: Sheet, col: "l1" | "bks"): BchInput => ({
  values: Object.fromEntries(s.items.map((i) => [String(i.no), val(i[col])])),
  notes: Object.fromEntries(s.items.filter((i) => i.note).map((i) => [String(i.no), "có diễn giải"])),
  subs: Object.fromEntries(s.items.filter((i) => "subL1" in i).map((i) => [String(i.no), (col === "l1" ? i.subL1 : i.subBks) ?? null])),
  projects: s.projects,
});

describe("KPI cá nhân BCH — khớp file Excel B4 v04 (33 chức danh)", () => {
  it("cấu hình hợp lệ: 33 chức danh, 352 tiêu chí, trọng số mỗi phiếu = 100%", () => {
    expect(bchConfigSchema.safeParse(cfg).success).toBe(true);
    expect(cfg.titles).toHaveLength(33);
    expect(cfg.titles.reduce((a, t) => a + t.criteria.length, 0)).toBe(352);
    for (const t of cfg.titles) expect(t.criteria.reduce((a, c) => a + c.weight, 0), t.name).toBe(100);
  });

  it("từng phiếu, 2 cột (cấp 1, BKS duyệt): điểm tiêu chí, nhóm, tổng, điểm A sau ĐKKC, xếp loại, xét thi đua, số tiêu chí BKS điều chỉnh", () => {
    expect(fx.sheets).toHaveLength(33);
    for (const s of fx.sheets) {
      const t = cfg.titles.find((x) => x.no === s.no)!;
      (["l1", "bks"] as const).forEach((col, k) => {
        const at = `${t.no}. ${t.name} [${col}]`;
        const r = computeBch(cfg, t, input(s, col), s.dkkc);
        for (const i of s.items) expect(r.items[String(i.no)], `${at} TC ${i.no}`).toEqual(score(col === "l1" ? i.scoreL1 : i.scoreBks));
        for (const [g, v] of Object.entries(s.groups)) expect(r.groups[g], `${at} nhóm ${g}`).toEqual(score(v[k]));
        expect(r.total, `${at} tổng`).toEqual(s.total[k]);
        expect(r.a, `${at} điểm A`).toEqual(s.a[k]);
        expect(r.classification, `${at} xếp loại`).toEqual(s.cls[k]);
        expect(awardBch(cfg, t, r, s.dkkc, s.clusterClass).text, `${at} xét thi đua`).toEqual(s.award[k]);
      });
      expect(bchChanged(t, input(s, "l1"), input(s, "bks")).length, `${t.name} BKS điều chỉnh`).toEqual(s.changed);
    }
  });

  it("quy tắc biên: trống = 0, thiếu diễn giải = 50%, N/A có/không lý do, nhóm toàn N/A chia lại, ĐKKC giới hạn 64/74, dòng phụ 6a, định mức theo số dự án", () => {
    const t = cfg.titles.find((x) => x.no === 4)!; // Chỉ huy trưởng hiện trường
    const full: BchInput = { values: {}, notes: {} };
    for (const c of t.criteria) { full.values[String(c.no)] = c.method === "PASS" ? "Đạt" : c.method === "RATIO" || c.method === "DOWN" ? (c.norm as number) : 0; full.notes[String(c.no)] = "x"; }
    const base = computeBch(cfg, t, full);
    expect(base.a).toBe(100);
    const c1 = String(t.criteria[0].no);
    expect(computeBch(cfg, t, { ...full, values: { ...full.values, [c1]: null } }).items[c1]).toBe(0);
    expect(computeBch(cfg, t, { ...full, notes: { ...full.notes, [c1]: "" } }).items[c1]).toBe(t.criteria[0].weight / 2);
    const na = t.criteria.find((c) => c.allowNa)!;
    expect(computeBch(cfg, t, { ...full, values: { ...full.values, [na.no]: "N/A" } }).items[String(na.no)]).toBe("NA");
    expect(computeBch(cfg, t, { ...full, values: { ...full.values, [na.no]: "N/A" }, notes: { ...full.notes, [na.no]: "" } }).items[String(na.no)]).toBe(0);
    expect(computeBch(cfg, t, { ...full, values: { ...full.values, [na.no]: "N/A" } }).a).toBe(100); // N/A có lý do: chia trọng số, vẫn đủ 100
    expect(computeBch(cfg, t, full, { I: true }).a).toBe(64);
    expect(computeBch(cfg, t, full, { III: true }).a).toBe(74);
    expect(awardBch(cfg, t, base, {}, "Cần cải thiện").eligible).toBe(false); // cấp quản lý cụm, cụm Cần cải thiện
    expect(awardBch(cfg, t, base, {}, "Tốt").eligible).toBe(true);
    expect(awardBch(cfg, t, base, { LT: true }, "Tốt").text).toBe("KHÔNG XÉT – lỗi KPI công trình");
    // QA/QC: dòng phụ 6a để trống hoặc > 0 → tiêu chí 6 = 0
    const q = cfg.titles.find((x) => x.criteria.some((c) => c.sub))!;
    const c6 = q.criteria.find((c) => c.sub)!;
    const qi: BchInput = { values: { [c6.no]: 0 }, notes: { [c6.no]: "x" }, subs: {} };
    expect(computeBch(cfg, q, qi).items[String(c6.no)]).toBe(0);
    expect(computeBch(cfg, q, { ...qi, subs: { [c6.no]: 0 } }).items[String(c6.no)]).toBe(c6.weight);
    // GĐĐH: định mức = định mức 1 dự án × số dự án; chưa nhập số dự án → 0 điểm
    const g = cfg.titles.find((x) => x.projects)!;
    const pc = g.criteria.find((c) => c.normPerProject)!;
    const gi: BchInput = { values: { [pc.no]: 0 }, notes: { [pc.no]: "x" } };
    expect(computeBch(cfg, g, gi).items[String(pc.no)]).toBe(0);
    expect(computeBch(cfg, g, { ...gi, projects: 3 }).items[String(pc.no)]).toBe(pc.weight);
  });
});
