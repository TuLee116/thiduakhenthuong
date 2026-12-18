/**
 * Quy trình 3 cấp THEO VAI TRÒ:
 *  - Cấp 2 = ai có vai trò INSPECTOR (Ban Kiểm soát) · Cấp 3 = ai có vai trò FINALIZER (Ban Lãnh đạo).
 *  - Trên phiếu, ô người duyệt = "" (BY_ROLE) nghĩa là "theo vai trò" — bất kỳ người giữ vai trò đó đều xử lý được;
 *    ô có id cụ thể (phân công tay, luồng cũ) thì chỉ người đó.
 */
import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";

export const BY_ROLE = "";
type A = { id: string; roles: Set<Role> };
export const isLevel2 = (a: A) => a.roles.has(Role.INSPECTOR);
export const isLevel3 = (a: A) => a.roles.has(Role.FINALIZER);

/** Người này xử lý được ô duyệt cấp 2 / cấp 3 này không */
export function holdsLevel(a: A, assigned: string | null | undefined, level: 2 | 3) {
  if (assigned === null || assigned === undefined) return false;
  if (assigned === BY_ROLE) return level === 2 ? isLevel2(a) : isLevel3(a);
  return assigned === a.id;
}

export const levelLabel = (level: 2 | 3) => (level === 2 ? "Ban Kiểm soát (vai trò Cấp 2)" : "Ban Lãnh đạo (vai trò Cấp 3)");

/** Người đang giữ vai trò Cấp 2 / Cấp 3 (đang hoạt động) */
export async function levelHolders(demo = false) {
  const users = await prisma.user.findMany({
    where: { active: true, deletedAt: null, isDemo: demo, roles: { some: { role: { in: [Role.INSPECTOR, Role.FINALIZER] } } } },
    select: { id: true, fullName: true, email: true, code: true, roles: { select: { role: true } } },
    orderBy: { fullName: "asc" },
  });
  const pick = (r: Role) => users.filter((u) => u.roles.some((x) => x.role === r)).map((u) => ({ id: u.id, name: u.fullName, login: u.email ? u.email.split("@")[0] : "" }));
  return { level2: pick(Role.INSPECTOR), level3: pick(Role.FINALIZER) };
}

const STAGE: Record<string, number | undefined> = { DRAFT: 0, RETURNED: 0, IN_REVIEW: 1, PENDING_FINAL: 2 };

/** Người chấm Cấp 1 của phiếu: người lập phiếu hoặc người được phân công (kiêm nhiệm 2–3 người chấm chung) */
export const isAssessor = (a: { id: string }, s: { assessorId: string; assessorIds?: string[] | null }) => s.assessorId === a.id || !!s.assessorIds?.includes(a.id);

/**
 * Người CHỈ là Cấp 1 trên phiếu (không giữ ô Cấp 2/3, không được xem toàn bộ kết quả):
 * không được thấy cột / điểm BKS kiểm tra và BLĐ chốt — máy chủ không gửi số liệu các cột đó.
 */
export function level1Only(a: A, s: { assessorId: string; assessorIds?: string[] | null; reviewerId: string; approverId: string | null }, seesAll: boolean) {
  void seesAll; // người chấm Cấp 1 của phiếu: luôn chỉ thấy cột mình, kể cả khi có quyền xem toàn bộ báo cáo
  return isAssessor(a, s) && !holdsLevel(a, s.reviewerId, 2) && !holdsLevel(a, s.approverId, 3);
}

/** Điều kiện Prisma: phiếu mà người này là người chấm Cấp 1 */
export const assessorWhere = (id: string) => ({ assessorIds: { has: id } });

/**
 * Quyền thao tác chung cho phiếu 3 cấp (KPI cá nhân theo chức danh, phiếu tự luận):
 *  cấp 1 = assessorIds (người chấm theo phân công) · cấp 2 = reviewerId (hoặc BY_ROLE) · cấp 3 = approverId (BY_ROLE / id; null = không có cấp 3, BKS chốt).
 *  live = đợt đang mở/đóng nộp và không tạm dừng; isSubject = chính người được đánh giá:
 *  được chấm Cấp 1 phiếu của mình khi file phân công ghi tự chấm (Hội đồng chấm), nhưng KHÔNG tự duyệt Cấp 2 / chốt Cấp 3.
 */
export function flowAccess(a: A, s: { status: string; assessorId: string; assessorIds?: string[] | null; reviewerId: string; approverId: string | null }, opts: { live: boolean; isSubject: boolean }) {
  const stage = STAGE[s.status] ?? null;
  const mine = stage === 0 ? isAssessor(a, s) : stage === 1 ? holdsLevel(a, s.reviewerId, 2) : stage === 2 ? holdsLevel(a, s.approverId, 3) : false;
  const turn = stage !== null && mine && opts.live && (!opts.isSubject || stage === 0);
  return {
    stage, involved: isAssessor(a, s) || holdsLevel(a, s.reviewerId, 2) || holdsLevel(a, s.approverId, 3),
    /** Cấp 2 (BKS) và Cấp 3 (Lãnh đạo) đều được chỉnh số của cột mình (nhận sẵn số của cấp trước) */
    myTurn: turn, edit: turn, editStage: turn ? stage : null,
    canSubmit: turn && stage === 0,
    /** Cấp 2 gửi cấp 3 xác nhận */
    canForward: turn && stage === 1 && s.approverId !== null,
    /** Chốt: cấp 3 xác nhận (kết quả = cột cấp 3); phiếu không có cấp 3 thì cấp 2 chốt */
    canFinalize: turn && ((stage === 1 && s.approverId === null) || stage === 2),
    /** Trả lại: cấp 2 → cấp 1; cấp 3 → cấp 2 */
    canReturn: turn && (stage === 1 || stage === 2),
  };
}
