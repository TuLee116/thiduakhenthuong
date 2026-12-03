import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { loginId, normalizeEmail } from "@/lib/email";

/** Tra tuyến duyệt của một hồ sơ (không kèm điểm) để chuyển người duyệt. Tra theo ID đăng nhập hoặc mã phòng ban. */
export const GET = route<{ id: string }>(async (req, { id }) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams.get("code")?.trim() ?? "";
  if (!q) throw notFound("Nhập ID đăng nhập hoặc mã phòng ban");
  const user = (await prisma.user.findUnique({ where: { email: normalizeEmail(q) } })) ?? (await prisma.user.findUnique({ where: { code: q.toUpperCase() } }));
  const ev = await prisma.evaluation.findFirst({
    where: { periodId: id, OR: [...(user ? [{ subjectUserId: user.id }] : []), { kind: "DEPARTMENT", snapshot: { path: ["code"], equals: q.toUpperCase() } }] },
    include: { steps: { orderBy: { level: "asc" }, include: { approver: { select: { code: true, email: true, fullName: true } } } } },
  });
  if (!ev) throw notFound("Không tìm thấy hồ sơ của người/phòng ban này trong đợt");
  const snap = ev.snapshot as Record<string, string>;
  const who = (u: { code: string; email: string | null; fullName: string }) => `${u.fullName} (${u.email ? loginId(u.email) : u.code})`;
  return {
    id: ev.id,
    label: ev.kind === "DEPARTMENT" ? `${snap.fullName} (phiếu phòng ban)` : `${user ? who(user) : snap.fullName} – ${snap.department}`,
    status: ev.status,
    steps: ev.steps.map((s) => ({ level: s.level, isFinal: s.isFinal, status: s.status, approver: who(s.approver) })),
  };
});
