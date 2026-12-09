import { loginId } from "@/lib/email";
import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Tìm người dùng để chọn người duyệt/chốt (quản trị) */
export const GET = route(async (req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return [];
  const rows = await prisma.user.findMany({
    where: { active: true, isDemo: false, OR: [{ email: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }, { code: { equals: q, mode: "insensitive" } }] },
    select: { id: true, code: true, email: true, fullName: true, department: { select: { name: true } }, position: { select: { name: true } } },
    take: 20,
    orderBy: { fullName: "asc" },
  });
  return rows.map((u) => ({ id: u.id, label: `${u.fullName} (${u.email ? loginId(u.email) : u.code}) – ${u.position.name}, ${u.department.name}` }));
});
