import { prisma } from "@/lib/db";
import { getPolicy, POLICY_KEYS } from "@/server/services/access";
import { fmtDateTime } from "@/lib/labels";
import PolicyForm from "./form";

export default async function Page() {
  const [policy, grades, positions] = await Promise.all([
    getPolicy(POLICY_KEYS.BKS),
    prisma.grade.findMany({ where: { active: true }, orderBy: [{ level: "desc" }, { code: "asc" }], include: { _count: { select: { users: { where: { active: true } } } } } }),
    prisma.position.findMany({ where: { active: true }, orderBy: { code: "asc" }, include: { _count: { select: { users: { where: { active: true } } } } } }),
  ]);
  const allowed = await prisma.user.count({ where: { active: true, OR: [{ gradeId: { in: policy.gradeIds } }, { positionId: { in: policy.positionIds } }] } });
  return (
    <>
      <div>
        <h1>Quyền mở Màn hình tổng (/bks)</h1>
        <p className="muted">
          Chỉ người có <b>cấp bậc</b> hoặc <b>chức vụ</b> được chọn dưới đây mới mở được /bks; người khác (kể cả chủ quản trị) bị chặn.
          Không chọn gì = không ai mở được. Hiện có <b>{allowed}</b> tài khoản đang hoạt động được mở. Cập nhật lần cuối: {fmtDateTime(policy.updatedAt)}.
        </p>
      </div>
      <PolicyForm
        policyKey="bks"
        gradeIds={policy.gradeIds}
        positionIds={policy.positionIds}
        grades={grades.map((g) => ({ id: g.id, label: `${g.code} – ${g.name}`, n: g._count.users }))}
        positions={positions.map((p) => ({ id: p.id, label: `${p.code} – ${p.name}`, n: p._count.users }))}
      />
    </>
  );
}
