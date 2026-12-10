import { Role, type Prisma } from "@prisma/client";
import { cookies, headers } from "next/headers";
import { moduleForPath, type AdminModule } from "@/config/admin-modules";
import { cache } from "react";
import { prisma } from "./db";
import { env } from "./env";
import { AppError, forbidden } from "./errors";
import { SESSION_COOKIE, readSession } from "./session";

export type Actor = {
  id: string;
  code: string;
  email: string | null;
  fullName: string;
  roles: Set<Role>;
  /** Phạm vi phòng ban theo vai trò: "ALL" hoặc tập id phòng ban */
  scopes: Map<Role, "ALL" | Set<string>>;
  sessionId: string;
  mustChangePassword: boolean;
  mfaVerified: boolean;
  mfaEnabled: boolean;
  /** Chủ hệ thống: mọi mục Quản trị */
  isOwner: boolean;
  /** Các mục Quản trị được cấp */
  adminModules: Set<string>;
  /** Tài khoản MÔ PHỎNG — chỉ thấy đợt xét mô phỏng */
  isDemo?: boolean;
  /** Xem điểm + chi tiết mọi hồ sơ (chỉ xem): Quản trị, HĐQT, nhân sự có quyền Màn hình tổng (BKS), Xem báo cáo toàn công ty */
  seesAllResults?: boolean;
};

type UserWithAuth = Prisma.UserGetPayload<{ include: { roles: true; scopes: true; adminGrants: true } }>;

/**
 * Chính sách xem kết quả toàn công ty theo cấp bậc / chức vụ — đọc mỗi request rất nhỏ nhưng lặp lại; giữ 30 giây.
 *  BKS: quyền Màn hình tổng (Ban Kiểm soát) · TOAN_CONG_TY: vị trí đánh giá cao nhất theo sơ đồ phân quyền.
 */
type Rule = { gradeIds: string[]; positionIds: string[] };
let policyCache: { at: number; v: Rule[] } | null = null;
async function wideViewPolicies() {
  if (policyCache && Date.now() - policyCache.at < 30_000) return policyCache.v;
  const v = await prisma.accessPolicy.findMany({ where: { key: { in: ["BKS", "TOAN_CONG_TY"] } }, select: { gradeIds: true, positionIds: true } });
  policyCache = { at: Date.now(), v };
  return v;
}
/** Gọi sau khi lưu chính sách để áp dụng ngay */
export function resetBksPolicyCache() { policyCache = null; }

/**
 * Xem điểm + chi tiết TOÀN CÔNG TY (chỉ xem): Quản trị, HĐQT, Ban Kiểm soát (quyền Màn hình tổng),
 * vị trí đánh giá cao nhất (chính sách "Xem toàn công ty"), người được cấp Xem báo cáo toàn công ty.
 * Người khác chỉ thấy đơn vị mình (phòng ban / công trình theo phạm vi và tuyến duyệt).
 */
export async function computeSeesAllResults(u: { isOwner: boolean; gradeId: string; positionId: string }, roles: Set<Role>, scopes: { role: Role; allDepartments: boolean }[]) {
  if (u.isOwner || roles.has(Role.ADMIN) || roles.has(Role.BOARD) || roles.has(Role.INSPECTOR)) return true; // Cấp 2 – BKS xem toàn bộ
  if (scopes.some((x) => x.role === Role.REPORT_VIEWER && x.allDepartments)) return true;
  return (await wideViewPolicies()).some((p) => p.gradeIds.includes(u.gradeId) || p.positionIds.includes(u.positionId));
}

export async function loadActor(userId: string, session: { id: string; mfaVerified: boolean }, preloaded?: UserWithAuth): Promise<Actor | null> {
  const u = preloaded ?? (await prisma.user.findUnique({ where: { id: userId }, include: { roles: true, scopes: true, adminGrants: true } }));
  if (!u || !u.active) return null;
  const roles = new Set<Role>(u.roles.map((r) => r.role));
  roles.add(Role.EMPLOYEE);
  const scopes = new Map<Role, "ALL" | Set<string>>();
  for (const s of u.scopes) {
    const cur = scopes.get(s.role);
    if (s.allDepartments || cur === "ALL") scopes.set(s.role, "ALL");
    else if (s.departmentId) {
      const set = (cur as Set<string>) ?? new Set<string>();
      set.add(s.departmentId);
      scopes.set(s.role, set);
    }
  }
  const seesAllResults = await computeSeesAllResults(u, roles, u.scopes);
  return {
    seesAllResults,
    id: u.id,
    code: u.code,
    email: u.email,
    fullName: u.fullName,
    roles,
    scopes,
    sessionId: session.id,
    mustChangePassword: u.isTempPassword,
    mfaVerified: session.mfaVerified,
    mfaEnabled: u.mfaEnabled,
    isOwner: u.isOwner,
    adminModules: new Set(u.adminGrants.map((g) => g.module)),
    isDemo: u.isDemo,
  };
}

/** Lấy người dùng hiện tại (đã cache theo request). null nếu chưa đăng nhập. */
export const getActor = cache(async (): Promise<Actor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const s = await readSession(token);
  if (!s) return null;
  return loadActor(s.userId, s, s.user);
});

/** Bắt buộc đăng nhập và đã đổi mật khẩu tạm (trừ khi allowTemp) */
export async function requireActor(opts: { allowTemp?: boolean } = {}) {
  const a = await getActor();
  if (!a) throw new AppError("UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
  if (a.mustChangePassword && !opts.allowTemp)
    throw new AppError("MUST_CHANGE_PASSWORD", "Bạn cần đổi mật khẩu trước khi sử dụng hệ thống.");
  return a;
}

export function hasRole(a: Actor, r: Role) {
  return a.roles.has(r);
}

export function assertRole(a: Actor, ...rs: Role[]) {
  if (!rs.some((r) => a.roles.has(r))) throw forbidden();
}

/** Quyền quản trị: vai trò ADMIN + MFA (khi bật ADMIN_MFA_REQUIRED) */
export function assertAdmin(a: Actor) {
  if (!a.roles.has(Role.ADMIN)) throw forbidden("Chức năng chỉ dành cho chủ quản trị");
  if (env.adminMfaRequired && !a.mfaVerified)
    throw new AppError("MFA_REQUIRED", "Cần xác thực hai lớp (MFA) để dùng chức năng quản trị");
}

/** Được mở mục Quản trị: chủ hệ thống, hoặc có vai trò quản trị + được cấp mục đó */
export function canAdmin(a: Actor, need: AdminModule | "any" | "owner") {
  if (a.isOwner) return true;
  if (!a.roles.has(Role.ADMIN) || need === "owner") return false;
  return need === "any" ? a.adminModules.size > 0 : a.adminModules.has(need);
}

/**
 * Quyền quản trị theo trang/API đang gọi (đường dẫn do middleware gắn vào header x-tdkt-path).
 * Truyền `need` để kiểm tra một mục cụ thể.
 */
export async function requireAdmin(need?: AdminModule | "any" | "owner") {
  const a = await requireActor();
  assertAdmin(a);
  const req = need ?? moduleForPath((await headers()).get("x-tdkt-path"));
  if (!canAdmin(a, req)) throw forbidden("Bạn chưa được cấp quyền mục quản trị này. Liên hệ chủ hệ thống.");
  return a;
}

/** Phạm vi phòng ban hợp nhất cho các vai trò chỉ định */
/** CBNV thường: chỉ có hồ sơ của chính mình (không duyệt, không chốt, không phạm vi xem) — giao diện tối giản */
export function isPersonalOnly(a: Actor) {
  if (a.seesAllResults) return false;
  if ([Role.MANAGER, Role.FINALIZER, Role.FUNCTIONAL_BOARD, Role.BOARD].some((r) => a.roles.has(r))) return false;
  const s = deptScope(a, Role.FUNCTIONAL_BOARD, Role.REPORT_VIEWER);
  return s !== "ALL" && s.size === 0;
}

export function deptScope(a: Actor, ...rs: Role[]): "ALL" | Set<string> {
  if (a.roles.has(Role.BOARD)) return "ALL"; // HĐQT xem toàn công ty
  if (a.seesAllResults && rs.includes(Role.REPORT_VIEWER)) return "ALL"; // Quản trị / BKS / Xem báo cáo toàn công ty: xem kết quả toàn công ty
  const out = new Set<string>();
  for (const r of rs) {
    if (!a.roles.has(r)) continue;
    const s = a.scopes.get(r);
    if (s === "ALL") return "ALL";
    s?.forEach((d) => out.add(d));
  }
  return out;
}
