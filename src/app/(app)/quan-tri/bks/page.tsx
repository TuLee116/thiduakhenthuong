import { sortByGrade } from "@/lib/text";
import { prisma } from "@/lib/db";
import { getPolicy, POLICY_KEYS } from "@/server/services/access";
import { fmtDateTime } from "@/lib/labels";
import PolicyForm from "./form";

export default async function Page() {
  const [policy, wide, grades, positions] = await Promise.all([
    getPolicy(POLICY_KEYS.BKS),
    getPolicy(POLICY_KEYS.TOAN_CONG_TY),
    prisma.grade.findMany({ where: { active: true }, orderBy: [{ level: "desc" }, { code: "asc" }], include: { _count: { select: { users: { where: { active: true } } } } } }),
    prisma.position.findMany({ where: { active: true }, include: { defaultGrade: true, _count: { select: { users: { where: { active: true } } } } } }).then(sortByGrade),
  ]);
  const count = (p: { gradeIds: string[]; positionIds: string[] }) => prisma.user.count({ where: { active: true, OR: [{ gradeId: { in: p.gradeIds } }, { positionId: { in: p.positionIds } }] } });
  const [allowed, wideN] = await Promise.all([count(policy), count(wide)]);
  const g = grades.map((x) => ({ id: x.id, label: `${x.code} – ${x.name}`, n: x._count.users }));
  const ps = positions.map((x) => ({ id: x.id, label: `${x.code} – ${x.name}`, n: x._count.users }));
  return (
    <div className="space-y-6">
      <div>
        <h1 className="!mb-1">Phân quyền xem</h1>
        <p className="muted text-sm">
          Nguyên tắc: <b>mỗi người chỉ thấy dữ liệu đơn vị mình</b> — phòng ban, công trình / Ban chỉ huy theo phạm vi và tuyến duyệt được giao.
          Ngoại lệ xem <b>toàn công ty</b> (chỉ xem, không sửa): HĐQT, Quản trị, Ban Kiểm soát (mục 1), vị trí đánh giá cao nhất (mục 2) và người được cấp vai trò “Xem báo cáo – toàn công ty”.
        </p>
      </div>
      <section className="card space-y-3">
        <div>
          <h2 className="!mb-1">1. Ban Kiểm soát — Màn hình tổng (/bks), Đôn đốc và xem toàn công ty</h2>
          <p className="muted text-sm">Không chọn gì = không ai mở được Màn hình tổng. Hiện có <b>{allowed}</b> tài khoản. Cập nhật: {fmtDateTime(policy.updatedAt)}.</p>
        </div>
        <PolicyForm policyKey="bks" gradeIds={policy.gradeIds} positionIds={policy.positionIds} grades={g} positions={ps} />
      </section>
      <section className="card space-y-3">
        <div>
          <h2 className="!mb-1">2. Vị trí đánh giá cao nhất — xem kết quả toàn công ty</h2>
          <p className="muted text-sm">Chọn cấp bậc / chức vụ đứng đầu sơ đồ phân quyền (vd Tổng Giám đốc, Phó TGĐ). Không mở Màn hình tổng, chỉ xem Báo cáo, Tổng quan xếp hạng, KPI cụm, KPI chức danh toàn công ty. Hiện có <b>{wideN}</b> tài khoản. Cập nhật: {fmtDateTime(wide.updatedAt)}.</p>
        </div>
        <PolicyForm policyKey="toan_cong_ty" gradeIds={wide.gradeIds} positionIds={wide.positionIds} grades={g} positions={ps} />
      </section>
    </div>
  );
}
