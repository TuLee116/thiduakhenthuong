import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";

/** Tra tuyến duyệt của một hồ sơ (không kèm điểm) để chuyển người duyệt */
export const GET = route<{ id: string }>(async (req, { id }) => {
  await requireAdmin();
  const code = new URL(req.url).searchParams.get("code")?.trim().toUpperCase() ?? "";
  const ev = await prisma.evaluation.findFirst({
    where: { periodId: id, OR: [{ subjectUser: { code } }, { kind: "DEPARTMENT", snapshot: { path: ["code"], equals: code } }] },
    include: { steps: { orderBy: { level: "asc" }, include: { approver: { select: { code: true, fullName: true } } } } },
  });
  if (!ev) throw notFound("Không tìm thấy hồ sơ với mã này trong đợt");
  const snap = ev.snapshot as Record<string, string>;
  return {
    id: ev.id,
    label: `${snap.code} – ${snap.fullName} (${snap.department})`,
    status: ev.status,
    steps: ev.steps.map((s) => ({ level: s.level, isFinal: s.isFinal, status: s.status, approver: `${s.approver.code} – ${s.approver.fullName}` })),
  };
});
