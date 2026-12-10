/**
 * Đồng bộ danh sách Công trình của 1 cụm theo Mã CT (dùng cho sửa tay và nhập Excel):
 *  - Mã đã có → cập nhật tên/hạng mục/thứ tự (giữ nguyên người đang thuộc công trình).
 *  - Mã đang thuộc cụm khác → chuyển sang cụm này; người thuộc công trình đổi cụm/khu vực theo.
 *  - Công trình bỏ khỏi danh sách: xoá; còn người đang làm việc tại đó thì CHẶN (chuyển người trước).
 */
import { invalid } from "@/lib/errors";
import type { Tx } from "@/lib/db";

export type ProjectInput = { code: string; name: string; parts?: string | null };

/** Công trình sẽ bị bỏ mà còn người đang thuộc: [{code,name,people}] */
export async function projectsInUse(tx: Pick<Tx, "siteProject">, siteId: string, keepCodes: string[]) {
  const gone = await tx.siteProject.findMany({
    where: { siteId, code: { notIn: keepCodes } },
    select: { code: true, name: true, _count: { select: { users: { where: { active: true, deletedAt: null } } } } },
  });
  return gone.filter((g) => g._count.users > 0).map((g) => ({ code: g.code, name: g.name, people: g._count.users }));
}

/** keepAlso: mã CT có mặt ở nơi khác trong cùng lần ghi (nhập Excel nhiều cụm) — không xoá, sẽ được chuyển cụm */
export async function syncSiteProjects(tx: Tx, site: { id: string; locationId: string }, list: ProjectInput[], keepAlso: string[] = []) {
  const codes = list.map((x) => x.code);
  const keep = [...codes, ...keepAlso];
  const dup = codes.find((c, i) => codes.indexOf(c) !== i);
  if (dup) throw invalid(`Mã CT ${dup} bị lặp trong danh sách`);
  const busy = await projectsInUse(tx, site.id, keep);
  if (busy.length) throw invalid(`Không bỏ được công trình còn người đang làm việc: ${busy.map((b) => `${b.code} ${b.name} (${b.people} người)`).join("; ")} — chuyển người sang nơi khác trước`);
  await tx.siteProject.deleteMany({ where: { siteId: site.id, code: { notIn: keep } } });
  const have = new Map((await tx.siteProject.findMany({ where: { code: { in: codes } } })).map((p) => [p.code, p]));
  for (const [i, x] of list.entries()) {
    const data = { siteId: site.id, name: x.name, parts: x.parts || null, order: i + 1 };
    const cur = have.get(x.code);
    if (!cur) { await tx.siteProject.create({ data: { code: x.code, ...data } }); continue; }
    if (cur.siteId !== site.id) {
      // Chuyển cụm: người kiêm nhiệm công trình này cùng công trình khác của cụm cũ → chặn (sẽ thành kiêm nhiệm khác cụm)
      const people = await tx.user.findMany({ where: { projects: { some: { id: cur.id } } }, select: { id: true, fullName: true, _count: { select: { projects: true } } } });
      const multi = people.filter((u) => u._count.projects > 1);
      if (multi.length) throw invalid(`Không chuyển được công trình ${cur.code} sang cụm khác: ${multi.map((u) => u.fullName).join(", ")} đang kiêm nhiệm nhiều công trình — sửa nơi làm việc của họ trước`);
      if (people.length) await tx.user.updateMany({ where: { id: { in: people.map((u) => u.id) } }, data: { siteId: site.id, locationId: site.locationId } });
    }
    await tx.siteProject.update({ where: { id: cur.id }, data });
  }
}
