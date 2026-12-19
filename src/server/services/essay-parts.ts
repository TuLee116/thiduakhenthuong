/**
 * PHIẾU TỰ LUẬN CÁ NHÂN — KIÊM NHIỆM: mỗi người chấm được phân công 1 phiếu RIÊNG, điểm chung theo trọng số.
 *  - 0–1 người chấm → 1 phiếu (100%).
 *  - ≥ 2 người chấm → mỗi người 1 phiếu; trọng số nhập từ file phân công (cột "Phân bổ trọng số", tổng 100%), không có thì chia đều.
 *  - Đợt đã có phiếu CHỐT của người này: giữ nguyên trọng số (không đổi điểm đã chốt).
 *  - Điểm chung = Σ trọng số × % điểm từng phiếu, chỉ khi đủ phiếu (tổng trọng số ≥ 99,9).
 */
import { EvalStatus, PeriodStatus, type Prisma } from "@prisma/client";
import type { Tx } from "@/lib/db";
import { fix100, givenWeights } from "./bch-parts";

/** Trọng số từng người chấm (theo thứ tự phân công); 1 người → null; có trọng số nhập từ file (đủ, tổng 100%) → dùng nguyên */
export const essayWeights = (n: number, given: (number | null)[] = []): (number | null)[] =>
  n > 1 ? givenWeights(given.length === n ? given : []) ?? fix100(Array.from({ length: n }, () => 100 / n)) : [null];

/** Người chấm (theo thứ tự phân công) + trọng số nhập từ file của từng CBNV */
export async function assignedWithWeights(db: Pick<Tx, "evalAssign">, userIds: string[]) {
  const m = new Map<string, { evs: string[]; ws: (number | null)[] }>();
  for (const r of await db.evalAssign.findMany({ where: { userId: { in: userIds } }, orderBy: { createdAt: "asc" }, select: { userId: true, evaluatorId: true, weight: true } })) {
    const x = m.get(r.userId) ?? { evs: [], ws: [] };
    if (!x.evs.includes(r.evaluatorId)) { x.evs.push(r.evaluatorId); x.ws.push(r.weight === null ? null : Number(r.weight)); }
    m.set(r.userId, x);
  }
  return m;
}

/**
 * Đồng bộ phiếu cá nhân (đợt chưa công bố) theo bảng phân công hiện tại:
 *  - ≥ 2 người chấm: phiếu khớp người chấm → trọng số; assessors = true: phiếu CHƯA CHỐT chỉ còn đúng 1 người chấm (tách phiếu chấm chung).
 *  - 1 người chấm, 1 phiếu: 100%; assessors = true → người chấm theo phân công.
 * Không tạo / xoá phiếu (người chấm còn thiếu phiếu: đề xuất ở trang Đề xuất). Trả số phiếu đã cập nhật.
 */
export async function syncEssayParts(tx: Pick<Tx, "evalAssign" | "essaySheet">, subjectIds: string[], opts: { assessors?: boolean } = {}) {
  if (!subjectIds.length) return 0;
  const sheets = await tx.essaySheet.findMany({
    where: { subjectType: "USER", subjectId: { in: [...new Set(subjectIds)] }, period: { status: { not: PeriodStatus.PUBLISHED } } },
    select: { id: true, periodId: true, subjectId: true, status: true, weight: true, assessorId: true, assessorIds: true }, orderBy: { createdAt: "asc" },
  });
  if (!sheets.length) return 0;
  const aw = await assignedWithWeights(tx, [...new Set(sheets.map((x) => x.subjectId))]); // người chấm theo thứ tự phân công + trọng số
  const groups = new Map<string, typeof sheets>();
  sheets.forEach((x) => groups.set(`${x.periodId}|${x.subjectId}`, [...(groups.get(`${x.periodId}|${x.subjectId}`) ?? []), x]));
  let n = 0;
  for (const list of groups.values()) {
    const evs = aw.get(list[0].subjectId)?.evs ?? [];
    const locked = list.some((x) => x.status === EvalStatus.FINALIZED); // đã có phiếu chốt → giữ trọng số đợt này
    const upd = async (s: (typeof list)[number], weight: number | null, ids: string[] | null) => {
      const data: Prisma.EssaySheetUpdateInput = {};
      if (!locked && (s.weight === null ? null : Number(s.weight)) !== weight) data.weight = weight;
      if (ids && opts.assessors && s.status !== EvalStatus.FINALIZED && ids.join() !== s.assessorIds.join()) {
        data.assessorIds = ids;
        data.assessorId = ids.includes(s.assessorId) ? s.assessorId : ids[0];
      }
      if (!Object.keys(data).length) return;
      await tx.essaySheet.update({ where: { id: s.id }, data: { ...data, version: { increment: 1 } } });
      n++;
    };
    if (!evs.length) continue; // không còn ai được phân công → giữ nguyên (quản trị xử lý)
    const ws = essayWeights(evs.length, aw.get(list[0].subjectId)?.ws);
    const left = [...list];
    const take = (f: (s: (typeof list)[number]) => boolean) => { const i = left.findIndex(f); return i < 0 ? null : left.splice(i, 1)[0]; };
    // 1) phiếu đúng người chấm · 2) người chấm mới nhận phiếu CHƯA CHỐT của người chấm cũ (thay người)
    const got = evs.map((e) => take((x) => x.assessorId === e) ?? take((x) => x.assessorIds.includes(e)));
    evs.forEach((_, i) => { got[i] ??= take((x) => x.status !== EvalStatus.FINALIZED && !x.assessorIds.some((a) => evs.includes(a))); });
    for (const [i, e] of evs.entries()) {
      const s = got[i];
      if (s) await upd(s, evs.length > 1 ? ws[i] : list.length === 1 ? null : s.weight === null ? null : Number(s.weight), evs.length > 1 ? [e] : evs);
    }
  }
  return n;
}
