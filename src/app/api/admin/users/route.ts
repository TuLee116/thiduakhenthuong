import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";

/** Tìm người dùng để chọn người duyệt/chốt (quản trị) */
export const GET = route(async (req) => {
  await requireAdmin();
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) return [];
  const rows = await prisma.user.findMany({
    where: { active: true, OR: [{ code: { contains: q, mode: "insensitive" } }, { fullName: { contains: q, mode: "insensitive" } }] },
    select: { id: true, code: true, fullName: true, department: { select: { name: true } }, position: { select: { name: true } } },
    take: 20,
    orderBy: { code: "asc" },
  });
  return rows.map((u) => ({ id: u.id, label: `${u.code} – ${u.fullName} (${u.position.name}, ${u.department.name})` }));
});
