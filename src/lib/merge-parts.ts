/**
 * KIÊM NHIỆM — CẤP 1 TÁCH, CẤP 2/3 GỘP:
 *  - Mỗi người chấm Cấp 1 điền & gửi phiếu riêng (phần).
 *  - Khi phần CUỐI CÙNG được gửi: số liệu các phần gộp vào PHIẾU CHÍNH (phần lập sớm nhất) → BKS duyệt / Lãnh đạo xác nhận 1 phiếu.
 *    Mọi thao tác Cấp 2/3 trên phiếu chính áp cho cả nhóm (gửi, chốt, trả lại, mở lại).
 *  - Trước khi đủ phần: BKS / Lãnh đạo chưa thao tác được (chờ đủ phiếu Cấp 1).
 */
import type { Prisma } from "@prisma/client";

export type Grp = { n: number; primaryId: string; ready: boolean; ids: string[] };
const L1_OPEN = ["DRAFT", "RETURNED"];

/** Nhóm phần của 1 người (≥ 2 phiếu) — phiếu chính = lập sớm nhất */
export function groupOf(sibs: { id: string; status: string; createdAt: Date }[]): Grp | null {
  if (sibs.length < 2) return null;
  const sorted = [...sibs].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  return { n: sibs.length, primaryId: sorted[0].id, ready: sibs.every((x) => !L1_OPEN.includes(x.status)), ids: sorted.map((x) => x.id) };
}

/** Gom nhóm theo khoá (người + đợt) */
export function groupsBy<T extends { id: string; status: string; createdAt: Date }>(rows: T[], key: (x: T) => string) {
  const m = new Map<string, T[]>();
  rows.forEach((x) => m.set(key(x), [...(m.get(key(x)) ?? []), x]));
  const out = new Map<string, Grp | null>();
  for (const [k, list] of m) out.set(k, groupOf(list));
  return out;
}

type Acc = { stage: number | null; myTurn: boolean; edit: boolean; editStage: number | null; canForward: boolean; canFinalize: boolean; canReturn: boolean; canReopen: boolean };
/** Cấp 2/3 chỉ thao tác trên phiếu chính, khi đủ phần Cấp 1 */
export function gateAccess<T extends Acc>(acc: T, g: Grp | null | undefined, id: string): T & { waiting: boolean } {
  if (!g) return { ...acc, waiting: false };
  const isPrimary = id === g.primaryId;
  if (acc.stage === 0) return { ...acc, waiting: false, canReopen: acc.canReopen && isPrimary };
  if (isPrimary && g.ready) return { ...acc, waiting: false };
  return { ...acc, waiting: isPrimary && !g.ready, myTurn: false, edit: false, editStage: null, canForward: false, canFinalize: false, canReturn: false, canReopen: acc.canReopen && isPrimary };
}

/** Trọng số % từng phần (null = chia đều) */
export const partWeight = (x: { weight: Prisma.Decimal | null }, n: number) => Math.round((x.weight === null ? 100 / n : Number(x.weight)) * 100) / 100;



/** Khoá đánh dấu phiếu chính đã gộp số liệu Cấp 1 */
export const MERGED = "_merged";
export const isMerged = (input: Prisma.JsonValue | undefined) => !!input && typeof input === "object" && !Array.isArray(input) && (input as Record<string, unknown>)[MERGED] === true;
