import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { computeStage, siteKpiConfigSchema, type SiteKpiConfig } from "@/server/kpi/site-kpi";
import { buildFixture } from "./helpers";

describe("KPI cụm — cột BCH: thực tế + diễn giải mới đủ điểm, thiếu diễn giải 50%", () => {
  it("tiêu chí Tiêu chí 03 có số mà thiếu diễn giải → 50% điểm đạt; có diễn giải → đủ; không bật quy tắc (BKS / Lãnh đạo) → đủ", async () => {
    await buildFixture({ open: false });
    const cfg = siteKpiConfigSchema.parse((await prisma.siteKpiTemplate.findUniqueOrThrow({ where: { code: "V21" } })).config) as SiteKpiConfig;
    const base = { contractCount: 4, contractValue: 900, plan: 500, actualSL: 460, slCum: null, docValue: 420, penalty: 0, unresolved: 0, iv1a: 4, explain: null, onTime: null,
      values: { "I.1": 0, "I.2": 1, "I.3": 1 } } as never;
    const full = computeStage(cfg, base);
    const half = computeStage(cfg, base, { noteRule: true });
    const noted = computeStage(cfg, { ...(base as object), notes: { "I.1": "Không phát sinh", "I.2": "01 vụ — BB 05/BB-AT", "I.3": "Đủ hồ sơ" } } as never, { noteRule: true });
    expect([half.items["I.2"], full.items["I.2"]]).toEqual([(full.items["I.2"] as number) / 2, full.items["I.2"]]);
    expect(half.halfNote).toEqual(expect.arrayContaining(["I.1", "I.2", "I.3"]));
    expect(noted.items["I.2"]).toBe(full.items["I.2"]);
    expect(noted.halfNote).not.toContain("I.2");
    expect(half.items["I.4"]).toBe(0); // chưa nhập số → 0 (dù có / không có diễn giải)
  });
});
