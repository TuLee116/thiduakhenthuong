import { ROLE_LABEL } from "@/lib/labels";
import { sortByGrade } from "@/lib/text";
import { prisma } from "@/lib/db";
import OrgForm from "./form";
import SiteImport from "./site-import";
import { Help, PageIntro } from "@/components/page-intro";

export default async function Page() {
  const [blocks, depts, locs, sites, positions, grades, counts] = await Promise.all([
    prisma.block.findMany({ where: { isDemo: false }, orderBy: { code: "asc" } }),
    prisma.department.findMany({ where: { isDemo: false }, orderBy: { code: "asc" }, include: { block: true } }),
    prisma.location.findMany({ where: { isDemo: false }, orderBy: { code: "asc" } }),
    prisma.site.findMany({ where: { isDemo: false }, orderBy: { code: "asc" }, include: { location: true, projects: { orderBy: { order: "asc" } } } }),
    prisma.position.findMany({ where: { isDemo: false }, include: { defaultGrade: true, _count: { select: { users: true } } }, orderBy: { name: "asc" } }).then(sortByGrade),
    prisma.grade.findMany({ where: { isDemo: false }, orderBy: { level: "desc" } }),
    prisma.user.groupBy({ by: ["departmentId"], _count: true, where: { active: true, isDemo: false } }),
  ]);
  const [reps, people] = await Promise.all([
    prisma.unitRep.findMany({ include: { user: { select: { id: true, fullName: true, email: true, code: true } } } }),
    prisma.user.findMany({ where: { active: true, isDemo: false, deletedAt: null }, select: { id: true, fullName: true, email: true, code: true, evaluator: true, titleText: true, position: { select: { name: true } } }, orderBy: { fullName: "asc" } }),
  ]);
  const repOf = (unit: string, id: string) => reps.filter((r) => r.unit === unit && r.unitId === id).map((r) => ({ id: r.user.id, name: r.user.fullName }));
  const [byLoc, bySite, projCounts] = await Promise.all([
    prisma.user.groupBy({ by: ["locationId"], _count: true, where: { active: true, isDemo: false } }),
    prisma.user.groupBy({ by: ["siteId"], _count: true, where: { active: true, isDemo: false, siteId: { not: null } } }),
    prisma.siteProject.findMany({ select: { id: true, _count: { select: { users: { where: { active: true, isDemo: false } } } } } }),
  ]);
  const projN = new Map(projCounts.map((x) => [x.id, x._count.users]));
  const locN = new Map(byLoc.map((x) => [x.locationId, x._count]));
  const siteN = new Map(bySite.map((x) => [x.siteId, x._count]));
  const cnt = new Map(counts.map((c) => [c.departmentId, c._count]));
  // Đơn vị trực thuộc (ẩn) không hiện như phòng ban; số CBNV thuộc thẳng Khối/Ban hiện ở mục Khối / Ban
  const directOf = new Map(depts.filter((d) => d.isDirect).map((d) => [d.blockId, d.id]));
  const deptCount = new Map<string, number>();
  depts.filter((d) => !d.isDirect).forEach((d) => deptCount.set(d.blockId, (deptCount.get(d.blockId) ?? 0) + 1));
  const data = {
    block: blocks.map((b) => ({ id: b.id, code: b.code, name: b.name, active: b.active, reps: repOf("BLOCK", b.id), extra: `${deptCount.get(b.id) ?? 0} phòng ban · ${cnt.get(directOf.get(b.id) ?? "") ?? 0} CBNV trực thuộc` })),
    department: depts.filter((d) => !d.isDirect).map((d) => ({ id: d.id, code: d.code, name: d.name, active: d.active, parentId: d.blockId, parent: d.block.name, extra: `${cnt.get(d.id) ?? 0} CBNV` })),
    location: locs.map((l) => ({ id: l.id, code: l.code, name: l.name, active: l.active, locationType: l.type, extra: l.type === "OFFICE" ? "Văn phòng" : "Khu vực công trình" })),
    site: sites.map((s) => ({ id: s.id, code: s.code, name: s.name, active: s.active, clusterKpi: s.clusterKpi, parentId: s.locationId, parent: s.location.name, reps: repOf("SITE", s.id), projects: s.projects.map((p) => ({ code: p.code, name: p.name, parts: p.parts ?? "" })) })),
    position: positions.map((p) => ({ id: p.id, code: p.code, name: p.name, active: p.active, defaultGradeId: p.defaultGradeId ?? undefined, defaultRoles: p.defaultRoles, holders: p._count.users,
      extra: [p.defaultGrade ? `Cấp ${p.defaultGrade.code}` : "Chưa gắn cấp", ...p.defaultRoles.map((r) => ROLE_LABEL[r])].join(" · ") })),
    grade: grades.map((g) => ({ id: g.id, code: g.code, name: g.name, active: g.active, level: g.level })),
  };
  // ── Sơ đồ & rà soát: trùng tên, khu vực chưa có cụm, mục không ai dùng ──
  const norm = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
  const dupes = (list: { name: string; code: string; active: boolean }[], label: string) => {
    const m = new Map<string, string[]>();
    list.filter((x) => x.active).forEach((x) => m.set(norm(x.name), [...(m.get(norm(x.name)) ?? []), `${x.name} (${x.code})`]));
    return [...m.values()].filter((v) => v.length > 1).map((v) => `${label} trùng tên: ${v.join(" · ")}`);
  };
  const activeBlocks = blocks.filter((b) => b.active);
  const realDepts = depts.filter((d) => !d.isDirect && d.active);
  const offices = locs.filter((l) => l.active && l.type === "OFFICE");
  const areas = locs.filter((l) => l.active && l.type === "CLUSTER");
  const blockUsers = (bid: string) => (cnt.get(directOf.get(bid) ?? "") ?? 0) + realDepts.filter((d) => d.blockId === bid).reduce((a, d) => a + (cnt.get(d.id) ?? 0), 0);
  const warns = [
    ...dupes(blocks, "Khối/Ban"), ...dupes(depts.filter((d) => !d.isDirect), "Phòng ban"), ...dupes(locs, "Văn phòng/Khu vực"), ...dupes(sites, "Cụm công trình"), ...dupes(positions, "Chức vụ"),
    ...areas.filter((a) => !sites.some((x) => x.active && x.locationId === a.id)).map((a) => `Khu vực “${a.name}” chưa có cụm công trình nào`),
  ];
  const unused = [
    ...activeBlocks.filter((b) => blockUsers(b.id) === 0 && !realDepts.some((d) => d.blockId === b.id)).map((b) => `Khối/Ban ${b.name} (${b.code})`),
    ...areas.filter((a) => !locN.get(a.id) && !sites.some((x) => x.locationId === a.id)).map((a) => `Khu vực ${a.name} (${a.code})`),
  ];

  return (
    <>
      <PageIntro title="Cơ cấu tổ chức" lead="Khối / Ban, phòng ban, khu vực, cụm công trình và chức vụ — nền cho phân quyền và đánh giá."
        help={[
          <>Mỗi CBNV có 2 thông tin độc lập: <b>Đơn vị</b> (Khối/Ban → Phòng ban) và <b>Nơi làm việc</b> (Văn phòng, hoặc Khu vực → Cụm công trình).</>,
          <>Văn phòng → Đánh giá Văn phòng · Khu vực / Cụm → Đánh giá Công trình.</>,
          <>Đơn vị mô phỏng <b>[MP]</b> không hiện ở đây — xoá tại <a href="/quan-tri/mo-phong">Mô phỏng đợt xét</a>.</>,
        ]} />

      {(warns.length > 0 || unused.length > 0) && (
        <section className="card space-y-1.5 text-sm">
          <h2 className="!mb-1">Cần rà soát</h2>
          {warns.map((w) => <div key={w} className="warn !py-1.5">{w}</div>)}
          {unused.length > 0 && <div className="muted text-xs">Chưa có ai / chưa có mục con (xoá được nếu thừa): {unused.join(" · ")}</div>}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card space-y-2">
          <div className="flex items-baseline justify-between"><h2 className="!mb-0">Đơn vị</h2><span className="muted text-xs">{activeBlocks.length} Khối/Ban · {realDepts.length} phòng ban</span></div>
          <ul className="org-tree">
            {activeBlocks.map((b) => {
              const ds = realDepts.filter((d) => d.blockId === b.id);
              return (
                <li key={b.id}>
                  <div className="org-node"><span className="font-semibold">{b.name}</span><span className="org-code">{b.code}</span><span className="org-n">{blockUsers(b.id)} người</span></div>
                  {ds.length > 0 && <ul>{ds.map((d) => <li key={d.id}><div className="org-node"><span>{d.name}</span><span className="org-code">{d.code}</span><span className="org-n">{cnt.get(d.id) ?? 0}</span></div></li>)}</ul>}
                </li>
              );
            })}
          </ul>
        </section>
        <section className="card space-y-2">
          <div className="flex items-baseline justify-between"><h2 className="!mb-0">Nơi làm việc</h2><span className="muted text-xs">{offices.length} văn phòng · {areas.length} khu vực · {sites.filter((x) => x.active).length} cụm · {sites.filter((x) => x.active).reduce((n, x) => n + x.projects.length, 0)} công trình</span></div>
          <ul className="org-tree">
            {offices.map((o) => <li key={o.id}><div className="org-node"><span className="font-semibold">🏢 {o.name}</span><span className="org-code">{o.code}</span><span className="org-n">{locN.get(o.id) ?? 0} người</span></div></li>)}
            {areas.map((a) => {
              const ss = sites.filter((x) => x.active && x.locationId === a.id);
              return (
                <li key={a.id}>
                  <div className="org-node"><span className="font-semibold">🏗 {a.name}</span><span className="org-code">{a.code}</span><span className="org-n">{locN.get(a.id) ?? 0} người</span></div>
                  {ss.length > 0 ? <ul>{ss.map((x) => (
                    <li key={x.id}>
                      {x.projects.length ? (
                        <details>
                          <summary className="org-node cursor-pointer"><span>{x.name}</span><span className="org-code">{x.code}</span><span className="text-xs text-slate-500">· {x.projects.length} công trình</span><span className="org-n">{siteN.get(x.id) ?? 0}</span></summary>
                          <ul>{x.projects.map((pj) => <li key={pj.id}><div className="org-node text-xs"><span>{pj.name}{pj.parts && <span className="text-slate-500"> — {pj.parts}</span>}</span><span className="org-code">{pj.code}</span><span className="org-n">{projN.get(pj.id) ?? 0}</span></div></li>)}</ul>
                        </details>
                      ) : <div className="org-node"><span>{x.name}</span><span className="org-code">{x.code}</span><span className="org-n">{siteN.get(x.id) ?? 0}</span></div>}
                    </li>
                  ))}</ul>
                    : <div className="ml-5 text-xs text-amber-700">Chưa có cụm công trình — nhập từ file Excel hoặc thêm ở thẻ “Cụm công trình” bên dưới</div>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <SiteImport />

      <h2 className="!mb-0 pt-2">Chỉnh sửa danh mục</h2>
      <Help items={[
        <>Người không thuộc phòng ban nào (HĐQT, Ban Kiểm soát, Giám đốc Khối): chọn đơn vị “Trực thuộc &lt;Khối/Ban&gt;” — có sẵn khi tạo Khối/Ban.</>,
        <>Xoá = xoá sạch (chỉ giữ Nhật ký và bản sao lưu). Mục còn người đang thuộc: chuyển người đi trước.</>,
      ]} />
      <OrgForm data={data} people={people.map((u) => ({ id: u.id, name: u.fullName, sub: `${u.email ? `${u.email.split("@")[0]} · ` : ""}${u.titleText || u.position.name}`, evaluator: u.evaluator }))} />
    </>
  );
}
