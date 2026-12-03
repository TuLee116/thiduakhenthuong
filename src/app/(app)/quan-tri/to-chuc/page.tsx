import { sortByGrade } from "@/lib/text";
import { prisma } from "@/lib/db";
import OrgForm from "./form";

export default async function Page() {
  const [blocks, depts, locs, sites, positions, grades, counts] = await Promise.all([
    prisma.block.findMany({ orderBy: { code: "asc" } }),
    prisma.department.findMany({ orderBy: { code: "asc" }, include: { block: true } }),
    prisma.location.findMany({ orderBy: { code: "asc" } }),
    prisma.site.findMany({ orderBy: { code: "asc" }, include: { location: true } }),
    prisma.position.findMany({ include: { defaultGrade: true }, orderBy: { name: "asc" } }).then(sortByGrade),
    prisma.grade.findMany({ orderBy: { level: "desc" } }),
    prisma.user.groupBy({ by: ["departmentId"], _count: true, where: { active: true } }),
  ]);
  const cnt = new Map(counts.map((c) => [c.departmentId, c._count]));
  const data = {
    block: blocks.map((b) => ({ id: b.id, code: b.code, name: b.name, active: b.active })),
    department: depts.map((d) => ({ id: d.id, code: d.code, name: d.name, active: d.active, parentId: d.blockId, parent: d.block.name, extra: `${cnt.get(d.id) ?? 0} CBNV` })),
    location: locs.map((l) => ({ id: l.id, code: l.code, name: l.name, active: l.active, locationType: l.type, extra: l.type === "OFFICE" ? "Văn phòng" : "Khu vực công trình" })),
    site: sites.map((s) => ({ id: s.id, code: s.code, name: s.name, active: s.active, parentId: s.locationId, parent: s.location.name })),
    position: positions.map((p) => ({ id: p.id, code: p.code, name: p.name, active: p.active, defaultGradeId: p.defaultGradeId ?? undefined, extra: p.defaultGrade ? `Cấp ${p.defaultGrade.code}` : "Chưa gắn cấp" })),
    grade: grades.map((g) => ({ id: g.id, code: g.code, name: g.name, active: g.active, level: g.level })),
  };
  return (
    <>
      <h1>Cơ cấu tổ chức</h1>
      <p className="muted">Mỗi CBNV có hai thông tin độc lập: <b>Đơn vị</b> (Khối / Ban → Phòng ban) và <b>Nơi làm việc</b> (Văn phòng, hoặc Khu vực công trình → Cụm công trình). Người ở <b>Văn phòng</b> vào màn hình Đánh giá Văn phòng; người ở <b>Khu vực / Cụm</b> vào Đánh giá Công trình. Không xóa danh mục đã dùng — chuyển sang “ngừng dùng” để giữ lịch sử.</p>
      <OrgForm data={data} />
    </>
  );
}
