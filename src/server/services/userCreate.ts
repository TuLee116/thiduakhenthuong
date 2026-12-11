import { Role } from "@prisma/client";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { z } from "zod";
import { projectShares } from "@/lib/work-parts";
import { assertAdmin, type Actor } from "@/lib/auth";
import { invalid } from "@/lib/errors";
import { EMAIL_RE, loginId, normalizeEmail } from "@/lib/email";
import { fold } from "@/lib/text";
import { generateTempPassword, hashPassword } from "@/lib/password";

/** Vai trò được cấp khi tạo tài khoản (quyền quản trị chỉ cấp qua “Vai trò”, có lý do) */
export const CREATABLE_ROLES = [Role.BOARD, Role.MANAGER, Role.INSPECTOR, Role.FINALIZER, Role.REPORT_VIEWER] as const;

/** Vai trò được gắn mặc định theo Chức vụ — chỉ vai trò không cần phạm vi phòng ban */
export const POSITION_DEFAULT_ROLES = [Role.BOARD, Role.MANAGER, Role.FINALIZER] as const;

/** Tên vai trò ghi trong Excel (đọc lại được bằng parseRoles) */
export const ROLE_EXCEL: Partial<Record<Role, string>> = {
  BOARD: "HĐQT", MANAGER: "Cấp 1", INSPECTOR: "Cấp 2 BKS", FINALIZER: "Cấp 3", REPORT_VIEWER: "Xem báo cáo",
};

/** Cấp bổ sung vai trò mặc định của chức vụ cho mọi người đang giữ chức vụ (chỉ thêm, không gỡ). Trả số vai trò đã thêm. */
export async function applyPositionDefaults(tx: Pick<typeof prisma, "user" | "userRole">, positionId: string, roles: Role[]) {
  const allowed = roles.filter((r) => (POSITION_DEFAULT_ROLES as readonly Role[]).includes(r));
  if (!allowed.length) return 0;
  const users = await tx.user.findMany({ where: { positionId }, select: { id: true } });
  if (!users.length) return 0;
  const r = await tx.userRole.createMany({ data: users.flatMap((u) => allowed.map((role) => ({ userId: u.id, role }))), skipDuplicates: true });
  return r.count;
}

/** Nhận diện vai trò từ mã ngắn hoặc tên tiếng Việt (có/không dấu) */
const ROLE_ALIASES: Record<string, Role | null> = {
  hdqt: Role.BOARD, "hoi dong quan tri": Role.BOARD,
  ql: Role.MANAGER, cbql: Role.MANAGER, bch: Role.MANAGER, "cbql/bch": Role.MANAGER, "quan ly": Role.MANAGER,
  chot: Role.FINALIZER, "nguoi chot": Role.FINALIZER,
  "cap 1": Role.MANAGER, "cap 2": Role.INSPECTOR, "cap 2 bks": Role.INSPECTOR, bks: Role.INSPECTOR, "ban kiem soat": Role.INSPECTOR,
  "cap 3": Role.FINALIZER, "ban lanh dao": Role.FINALIZER, bld: Role.FINALIZER,
  xembc: Role.REPORT_VIEWER, "xem bao cao": Role.REPORT_VIEWER,
  cbnv: null, "nhan vien": null, "": null,
};

export function parseRoles(text: string | null | undefined): { roles: Role[]; errors: string[] } {
  const roles = new Set<Role>();
  const errors: string[] = [];
  for (const raw of (text ?? "").split(/[,;\n]/)) {
    const k = fold(raw);
    if (!k) continue;
    if (!(k in ROLE_ALIASES)) errors.push(`Vai trò "${raw.trim()}" không hợp lệ (dùng: HĐQT, CBQL/BCH, BĐH chức năng, Người chốt, Xem báo cáo)`);
    else if (ROLE_ALIASES[k]) roles.add(ROLE_ALIASES[k]!);
  }
  return { roles: [...roles], errors };
}

export type NewUser = {
  fullName: string;
  /** Không có = người chỉ được đánh giá (không đăng nhập, không cấp mật khẩu) */
  email: string | null;
  code?: string | null;
  positionId: string;
  gradeId: string;
  departmentId: string;
  locationId: string;
  siteId: string | null;
  /** Công trình: 1 công trình hoặc nhiều công trình kiêm nhiệm (có thể khác cụm) */
  projectIds?: string[];
  /** Trọng số % thời gian từng công trình kiêm nhiệm (thiếu = chia đều) */
  projectWeights?: Record<string, number>;
  /** Tài khoản đánh giá (được đăng nhập); CBNV nhập Excel = false */
  evaluator?: boolean;
  titleText?: string | null;
  rankText?: string | null;
  roles: Role[];
  note: string | null;
};

/**
 * Tạo tài khoản kèm mật khẩu tạm (hiển thị MỘT lần). Không có mã → tự sinh mã nội bộ NV00001…
 * Dùng chung cho nhập Excel và thêm thủ công.
 */
export async function createUsers(adminId: string, users: NewUser[], log: { action: string; entityType: string; entityId?: string | null }, onDone?: (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => Promise<void>) {
  const used = new Set((await prisma.user.findMany({ select: { code: true } })).map((u) => u.code));
  users.forEach((u) => u.code && used.add(u.code));
  let seq = 0;
  const codes = users.map((u) => {
    if (u.code) return u.code;
    let c: string;
    do c = `NV${String(++seq).padStart(5, "0")}`; while (used.has(c));
    used.add(c);
    return c;
  });

  // Băm mật khẩu song song có giới hạn (trước transaction để transaction ngắn)
  const temps: { tempPassword: string; hash: string | null }[] = [];
  for (let i = 0; i < users.length; i += 8) {
    temps.push(...(await Promise.all(users.slice(i, i + 8).map(async (u) => {
      if (!u.email) return { tempPassword: "", hash: null as string | null };
      const tempPassword = generateTempPassword();
      return { tempPassword, hash: await hashPassword(tempPassword) };
    }))));
  }
  const expires = new Date(Date.now() + env.tempPasswordHours * 3600_000);
  const ids: string[] = [];
  await prisma.$transaction(
    async (tx) => {
      for (const [i, u] of users.entries()) {
        const created = await tx.user.create({
          data: {
            code: codes[i], fullName: u.fullName, email: u.email, note: u.note || null,
            positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, locationId: u.locationId, siteId: u.siteId, evaluator: u.evaluator ?? false, titleText: u.titleText || null, rankText: u.rankText || null, ...(u.projectIds?.length ? { projects: { connect: u.projectIds.map((id) => ({ id })) }, projectWeights: u.projectWeights ?? {} } : {}),
            passwordHash: temps[i].hash, isTempPassword: true, tempPasswordExpires: u.email ? expires : null, credentialIssuedAt: u.email ? new Date() : null,
          },
        });
        ids.push(created.id);
        const roles = u.roles.filter((r) => (CREATABLE_ROLES as readonly Role[]).includes(r));
        if (roles.length) await tx.userRole.createMany({ data: [...new Set(roles)].map((role) => ({ userId: created.id, role })) });
      }
      if (onDone) await onDone(tx);
      await audit({ actorId: adminId, action: log.action, entityType: log.entityType, entityId: log.entityId ?? (users.length === 1 ? ids[0] : null), after: { created: users.length, emails: users.slice(0, 50).map((u) => u.email) } }, tx);
    },
    { timeout: 120_000 },
  );
  return {
    created: users.length,
    expires,
    credentials: users.flatMap((u, i) => (u.email ? [{ id: ids[i], email: u.email, loginId: loginId(u.email), fullName: u.fullName, tempPassword: temps[i].tempPassword }] : [])),
  };
}

// ───────── Thêm tài khoản thủ công ─────────


export const manualAccountSchema = z.object({
  fullName: z.string().trim().min(2, "Nhập họ tên").max(200),
  email: z.string().trim().min(1, "Nhập ID đăng nhập").max(254),
  positionId: z.string().min(1, "Chọn chức vụ"),
  gradeId: z.string().min(1, "Chọn cấp bậc"),
  departmentId: z.string().min(1, "Chọn phòng ban"),
  /** Bỏ trống cả hai = Văn phòng mặc định */
  locationId: z.string().nullable().optional(),
  siteId: z.string().nullable().optional(),
  /** Tài khoản đánh giá (được đăng nhập) — thêm thủ công mặc định là tài khoản đánh giá */
  evaluator: z.boolean().optional(),
  titleText: z.string().trim().max(120).nullable().optional(),
  rankText: z.string().trim().max(60).nullable().optional(),
  /** Công trình: 1 hoặc nhiều (kiêm nhiệm, có thể khác cụm); cụm chính = cụm đã chọn hoặc cụm của công trình đầu */
  projectIds: z.array(z.string()).max(100).optional(),
  projectWeights: z.record(z.string(), z.number().positive().max(100)).optional(),
  roles: z.array(z.enum(CREATABLE_ROLES)).default([]),
  note: z.string().trim().max(1000).nullable().optional(),
});

export async function createAccount(admin: Actor, input: z.infer<typeof manualAccountSchema>) {
  assertAdmin(admin);
  const email = normalizeEmail(input.email);
  if (!EMAIL_RE.test(email)) throw invalid("ID đăng nhập / email không hợp lệ");
  if (await prisma.user.findUnique({ where: { email } })) throw invalid(`Email ${email} đã có tài khoản`);
  const pids = [...new Set(input.projectIds ?? [])];
  const projects = pids.length ? await prisma.siteProject.findMany({ where: { id: { in: pids } } }) : [];
  if (projects.length !== pids.length) throw invalid("Công trình không hợp lệ");
  if (projects.length && input.siteId && !projects.some((x) => x.siteId === input.siteId)) throw invalid("Không có công trình nào thuộc cụm đã chọn");
  const weights = Object.fromEntries(Object.entries(input.projectWeights ?? {}).filter(([id]) => pids.includes(id)));
  const shareErr = projectShares(projects, weights).error;
  if (shareErr) throw invalid(shareErr);
  const siteId = input.siteId ?? projects[0]?.siteId ?? null;
  const [pos, grade, dept, site, locs] = await Promise.all([
    prisma.position.findFirst({ where: { id: input.positionId, active: true } }),
    prisma.grade.findFirst({ where: { id: input.gradeId, active: true } }),
    prisma.department.findFirst({ where: { id: input.departmentId, active: true } }),
    siteId ? prisma.site.findFirst({ where: { id: siteId, active: true } }) : null,
    prisma.location.findMany({ where: { active: true } }),
  ]);
  if (!pos || !grade || !dept) throw invalid("Chức vụ, cấp bậc hoặc phòng ban không hợp lệ");
  if (siteId && !site) throw invalid("Cụm công trình không hợp lệ");
  let locationId = site?.locationId ?? input.locationId ?? null;
  if (input.locationId && site && site.locationId !== input.locationId) throw invalid("Cụm công trình không thuộc khu vực đã chọn");
  if (locationId && !locs.some((l) => l.id === locationId)) throw invalid("Nơi làm việc không hợp lệ");
  if (!locationId) {
    const office = locs.filter((l) => l.type === "OFFICE").sort((a, b) => a.name.localeCompare(b.name, "vi"));
    locationId = (office.find((l) => l.code.toUpperCase() === "VP") ?? office[0])?.id ?? null;
    if (!locationId) throw invalid("Chưa có Văn phòng trong danh mục — tạo ở mục Tổ chức");
  }
  const r = await createUsers(
    admin.id,
    [{ fullName: input.fullName, email, positionId: pos.id, gradeId: grade.id, departmentId: dept.id, locationId, siteId: site?.id ?? null, projectIds: pids, projectWeights: weights, evaluator: input.evaluator ?? true, titleText: input.titleText ?? null, rankText: input.rankText ?? null, roles: input.roles, note: input.note ?? null }],
    { action: "account.created_manual", entityType: "User" },
  );
  return { ...r.credentials[0], expires: r.expires };
}

// ───────── Lịch sử đăng nhập ─────────

const LOGIN_ACTIONS: Record<string, string> = {
  "auth.login": "Đăng nhập",
  "auth.login_failed": "Đăng nhập sai",
  "auth.password_changed": "Đổi mật khẩu",
  "auth.mfa_verified": "Xác thực MFA",
  "account.temp_issued": "Được cấp mã tạm",
  "account.temp_reissued": "Được cấp lại mã tạm",
};

export async function loginHistory(admin: Actor, userId: string, take = 30) {
  assertAdmin(admin);
  const rows = await prisma.auditLog.findMany({
    where: { entityType: "User", entityId: userId, action: { in: Object.keys(LOGIN_ACTIONS) } },
    orderBy: { at: "desc" },
    take,
    select: { at: true, action: true, ip: true },
  });
  return rows.map((r) => ({ at: r.at, label: LOGIN_ACTIONS[r.action], ok: r.action !== "auth.login_failed", ip: r.ip }));
}
