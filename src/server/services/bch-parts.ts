/**
 * CHIA PHẦN PHIẾU KPI CHỨC DANH cho người KIÊM NHIỆM — mỗi người chấm 1 phiếu riêng, điểm chung theo trọng số.
 *  - Có phân công chấm (bảng người đánh giá):
 *      1 người chấm → 1 phiếu (100%).
 *      ≥ 2 người chấm → MỖI NGƯỜI 1 PHIẾU RIÊNG (không chấm chung). Trọng số: theo cụm / công trình của người được chấm
 *      ƯU TIÊN trọng số nhập từ file phân công (cột "Phân bổ trọng số", mỗi người chấm 1 trọng số, tổng 100%);
 *      không có thì theo cụm / công trình của người được chấm khi mỗi người chấm khớp 1 cụm và cụm nào cũng có người chấm
 *      (trọng số cụm chia đều cho người chấm cùng cụm); không thì chia đều.
 *  - Phiếu đã có phần CHỐT trong đợt: giữ nguyên trọng số của đợt đó (không đổi điểm đã chốt).
 *  - Chưa có phân công: mỗi cụm 1 phần, đại diện cụm đó chấm (trọng số theo cụm).
 *  - Điểm chung = Σ trọng số × điểm A từng phần (bch-kpi-sheets).
 */
import { EvalStatus, PeriodStatus, type Prisma } from "@prisma/client";
import type { Tx } from "@/lib/db";
import { workParts } from "@/lib/work-parts";

type Db = Pick<Tx, "user" | "unitRep" | "evalAssign">;
export type WorkUser = { id: string; siteId: string | null; projectWeights: unknown; projects: { id: string; code: string; name: string; siteId: string }[] };
/** 1 phần: người chấm (null = theo đại diện cụm) · cụm · trọng số % (null = 1 phiếu duy nhất) · danh sách người chấm Cấp 1 */
export type PlanPart = { evaluatorId: string | null; siteId: string | null; weight: number | null; assessorIds: string[] };

const r2 = (x: number) => Math.round(x * 100) / 100;
/** Làm tròn 2 chữ số, phần chênh dồn vào phần cuối để tổng đúng 100 */
export const fix100 = (ws: number[]) => { const out = ws.map(r2); const d = r2(100 - out.reduce((a, b) => a + b, 0)); if (out.length && d) out[out.length - 1] = r2(out[out.length - 1] + d); return out; };

/** Trọng số nhập từ file phân công: đủ cho mọi người chấm (≥ 2) và tổng ≈ 100 → làm tròn 2 số; không thì null (hệ thống tự tính) */
export const givenWeights = (ws: (number | null)[]): number[] | null =>
  ws.length > 1 && ws.every((w) => w !== null && w >= 0) && Math.abs((ws as number[]).reduce((a, b) => a + b, 0) - 100) <= 0.5 ? fix100(ws as number[]) : null;

export async function planBchParts(db: Db, u: WorkUser): Promise<PlanPart[]> {
  const cum = workParts(u);
  const rows = await db.evalAssign.findMany({ where: { userId: u.id }, orderBy: { createdAt: "asc" }, select: { evaluatorId: true, weight: true } });
  const assigned = [...new Set(rows.map((x) => x.evaluatorId))];
  const wOf = (id: string) => { const w = rows.find((x) => x.evaluatorId === id)?.weight; return w === null || w === undefined ? null : Number(w); };
  const reps = await db.unitRep.findMany({ where: { unit: "SITE", unitId: { in: cum.map((x) => x.siteId) } }, orderBy: { id: "asc" } });
  if (!assigned.length) {
    // Chưa phân công: mỗi cụm 1 phần, đại diện cụm chấm
    return cum.map((x) => ({ evaluatorId: null, siteId: x.siteId, weight: cum.length > 1 ? x.weight : null, assessorIds: reps.filter((r) => r.unitId === x.siteId).map((r) => r.userId).slice(0, 1) }));
  }
  const evs = await db.user.findMany({ where: { id: { in: assigned } }, select: { id: true, siteId: true, projects: { select: { siteId: true } } } });
  const at = (id: string, siteId: string) => { const e = evs.find((y) => y.id === id); return !!e && (e.siteId === siteId || e.projects.some((x) => x.siteId === siteId) || reps.some((r) => r.unitId === siteId && r.userId === id)); };
  const siteOf = new Map(assigned.map((id) => [id, cum.find((x) => at(id, x.siteId))?.siteId ?? null]));
  const home = u.siteId ?? cum[0]?.siteId ?? null;
  if (assigned.length === 1) return [{ evaluatorId: assigned[0], siteId: siteOf.get(assigned[0]) ?? home, weight: null, assessorIds: assigned }];
  // Trọng số nhập từ file (đủ, tổng 100%) → dùng nguyên; không thì theo cụm khi khớp trọn vẹn; không nữa thì chia đều
  const given = givenWeights(assigned.map(wOf));
  if (given) return assigned.map((id, i) => ({ evaluatorId: id, siteId: siteOf.get(id) ?? home, weight: given[i], assessorIds: [id] }));
  const byCum = cum.length > 1 && assigned.every((id) => siteOf.get(id)) && cum.every((x) => assigned.some((id) => siteOf.get(id) === x.siteId));
  const raw = assigned.map((id) => {
    if (!byCum) return 100 / assigned.length;
    const s = siteOf.get(id)!;
    return (cum.find((x) => x.siteId === s)?.weight ?? 0) / assigned.filter((y) => siteOf.get(y) === s).length;
  });
  const ws = fix100(raw);
  return assigned.map((id, i) => ({ evaluatorId: id, siteId: siteOf.get(id) ?? home, weight: ws[i], assessorIds: [id] }));
}

/**
 * Đồng bộ phiếu đã có của người (đợt chưa công bố) theo kế hoạch chia phần hiện tại:
 *  - trọng số, cụm của phần (mọi trạng thái);
 *  - assessors = true: người chấm của phiếu CHƯA CHỐT (tách phiếu chấm chung: phiếu giữ cho người lập, người kia nhận phần riêng khi đề xuất).
 * Không tạo / xoá phiếu. Trả số phiếu đã cập nhật.
 */
export async function syncBchParts(tx: Pick<Tx, "user" | "unitRep" | "evalAssign" | "bchKpiSheet">, userIds: string[], opts: { assessors?: boolean } = {}) {
  if (!userIds.length) return 0;
  const sheets = await tx.bchKpiSheet.findMany({
    where: { userId: { in: [...new Set(userIds)] }, period: { status: { not: PeriodStatus.PUBLISHED } } },
    select: { id: true, userId: true, periodId: true, siteId: true, weight: true, status: true, assessorId: true, assessorIds: true }, orderBy: { createdAt: "asc" },
  });
  if (!sheets.length) return 0;
  const users = await tx.user.findMany({ where: { id: { in: [...new Set(sheets.map((x) => x.userId))] } }, select: { id: true, siteId: true, projectWeights: true, projects: { select: { id: true, code: true, name: true, siteId: true } } } });
  let n = 0;
  for (const u of users) {
    const plan = await planBchParts(tx, u);
    const periods = new Map<string, typeof sheets>();
    sheets.filter((x) => x.userId === u.id).forEach((x) => periods.set(x.periodId, [...(periods.get(x.periodId) ?? []), x]));
    for (const list of periods.values()) {
      const locked = list.some((x) => x.status === EvalStatus.FINALIZED); // đã có phần chốt → giữ trọng số đợt này
      const left = [...list];
      const take = (f: (s: (typeof list)[number]) => boolean) => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
      // Người chấm bị thay: phiếu chưa chốt của họ bàn giao cho người chấm mới chưa có phiếu (giữ số liệu đã nhập)
      const evs = plan.flatMap((p) => (p.evaluatorId ? [p.evaluatorId] : []));
      const handOver = opts.assessors && evs.length ? list.filter((x) => x.status !== EvalStatus.FINALIZED && !x.assessorIds.some((id) => evs.includes(id))) : [];
      for (const part of plan) {
        // Khớp phiếu: người chấm (ưu tiên người lập) → cụm
        const s = part.evaluatorId
          ? take((x) => x.assessorId === part.evaluatorId) ?? take((x) => x.assessorIds.includes(part.evaluatorId!)) ?? take((x) => handOver.includes(x))
          : take((x) => x.siteId === part.siteId) ?? (plan.length === 1 ? take(() => true) : null);
        if (!s) continue;
        // Chỉ còn 1 phiếu cho người này → 100%; còn phần chưa đề xuất → giữ trọng số theo kế hoạch
        const weight = plan.length > 1 ? part.weight : null;
        const data: Prisma.BchKpiSheetUpdateInput = {};
        if (!locked && (s.weight === null ? null : Number(s.weight)) !== weight) data.weight = weight;
        if (part.siteId && s.siteId !== part.siteId && s.status !== EvalStatus.FINALIZED) data.site = { connect: { id: part.siteId } };
        if (opts.assessors && s.status !== EvalStatus.FINALIZED && part.assessorIds.length && part.assessorIds.join() !== s.assessorIds.join()) {
          data.assessorIds = part.assessorIds;
          data.assessorId = part.assessorIds.includes(s.assessorId) ? s.assessorId : part.assessorIds[0];
          data.version = { increment: 1 };
        }
        if (Object.keys(data).length) { await tx.bchKpiSheet.update({ where: { id: s.id }, data }); n++; }
      }
      // Bớt người chấm: phiếu nháp CHƯA NHẬP GÌ của người bị bớt → bỏ, nếu không BKS chờ mãi phần này. Đã có số liệu → giữ (Kiểm tra dữ liệu báo)
      const drop = left.filter((x) => handOver.includes(x) && x.status === EvalStatus.DRAFT).map((x) => x.id);
      if (drop.length) n += (await tx.bchKpiSheet.deleteMany({ where: { id: { in: drop }, entries: { none: {} } } })).count;
    }
  }
  return n;
}
