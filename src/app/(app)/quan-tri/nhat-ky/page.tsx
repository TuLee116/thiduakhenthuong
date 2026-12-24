import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import { loginId, normalizeEmail } from "@/lib/email";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/labels";
import { ACTION_GROUPS, ENTITY_LABEL, actionLabel, actionTone, collectIds, diffRows, fmtValue, listChange } from "@/lib/audit-labels";

/** Tên thật của các mã id (tài khoản, đợt, phiếu, đơn vị…) — để nhật ký đọc được */
async function nameMap(ids: string[]) {
  const m = new Map<string, string>();
  if (!ids.length) return m;
  const w = { where: { id: { in: ids } } };
  const snap = (x: unknown) => { const o = (x ?? {}) as { fullName?: string; name?: string; code?: string }; return o.fullName ?? o.name ?? o.code ?? ""; };
  const [users, periods, sites, blocks, depts, bch, site, block, essay, votes, awards, positions, grades, essayT, bchT, siteT, blockT] = await Promise.all([
    prisma.user.findMany({ ...w, select: { id: true, fullName: true } }), prisma.period.findMany({ ...w, select: { id: true, name: true } }),
    prisma.site.findMany({ ...w, select: { id: true, name: true } }), prisma.block.findMany({ ...w, select: { id: true, name: true } }), prisma.department.findMany({ ...w, select: { id: true, name: true } }),
    prisma.bchKpiSheet.findMany({ ...w, select: { id: true, snapshot: true } }), prisma.siteKpiSheet.findMany({ ...w, select: { id: true, snapshot: true } }),
    prisma.blockKpiSheet.findMany({ ...w, select: { id: true, snapshot: true } }), prisma.essaySheet.findMany({ ...w, select: { id: true, snapshot: true } }),
    prisma.voteCampaign.findMany({ ...w, select: { id: true, name: true } }), prisma.customAward.findMany({ ...w, select: { id: true, name: true } }),
    prisma.position.findMany({ ...w, select: { id: true, name: true } }), prisma.grade.findMany({ ...w, select: { id: true, code: true } }),
    prisma.essayTemplate.findMany({ ...w, select: { id: true, name: true } }), prisma.bchKpiTemplate.findMany({ ...w, select: { id: true, name: true } }),
    prisma.siteKpiTemplate.findMany({ ...w, select: { id: true, name: true } }), prisma.blockKpiTemplate.findMany({ ...w, select: { id: true, name: true } }),
  ]);
  for (const x of [...users.map((u) => [u.id, u.fullName]), ...[...periods, ...sites, ...blocks, ...depts, ...votes, ...awards, ...positions, ...essayT, ...bchT, ...siteT, ...blockT].map((x) => [x.id, x.name]), ...grades.map((g) => [g.id, g.code]),
    ...[...bch, ...site, ...block, ...essay].map((x) => [x.id, snap(x.snapshot)])] as [string, string][]) if (x[1]) m.set(x[0], x[1]);
  return m;
}

type SP = Record<string, string | undefined>;
const BIG = 200_000; // byte

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const where: Prisma.AuditLogWhereInput = {
    ...(sp.action ? { action: { startsWith: sp.action } } : {}),
    ...(sp.entityId ? { entityId: sp.entityId } : {}),
  };
  if (sp.actor) {
    const u = (await prisma.user.findUnique({ where: { email: normalizeEmail(sp.actor) } })) ?? (await prisma.user.findUnique({ where: { code: sp.actor.trim().toUpperCase() } }));
    where.actorId = u?.id ?? "__none__";
  }
  const take = 100;
  const [list, total] = await Promise.all([
    prisma.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: (page - 1) * take, take, select: { id: true, at: true, actorId: true, action: true, entityType: true, entityId: true, reason: true } }),
    prisma.auditLog.count({ where }),
  ]);
  // Bản ghi lớn (vd bản sao dữ liệu luồng cũ): không nạp vào trang, chỉ cho tải JSON
  const ids = list.map((r) => r.id);
  const sizes = ids.length ? await prisma.$queryRaw<{ id: string; size: number }[]>`SELECT id, (COALESCE(pg_column_size(before), 0) + COALESCE(pg_column_size(after), 0))::int AS size FROM "AuditLog" WHERE id = ANY(${ids})` : [];
  const big = new Map(sizes.filter((x) => x.size > BIG).map((x) => [x.id, x.size]));
  const data = new Map((await prisma.auditLog.findMany({ where: { id: { in: ids.filter((x) => !big.has(x)) } }, select: { id: true, before: true, after: true } })).map((r) => [r.id, r]));
  const rows = list.map((r) => ({ ...r, before: data.get(r.id)?.before ?? null, after: data.get(r.id)?.after ?? null, big: big.get(r.id) ?? 0 }));
  const actors = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId).filter(Boolean) as string[])] } }, select: { id: true, code: true, email: true, fullName: true } });
  const am = new Map(actors.map((a) => [a.id, `${a.fullName}${a.email ? ` (${loginId(a.email)})` : ""}`]));
  const refIds = new Set(rows.flatMap((r) => (r.entityId ? [r.entityId] : [])));
  for (const r of rows) { collectIds(r.before, refIds); collectIds(r.after, refIds); }
  const names = await nameMap([...refIds]);
  const qs = (extra: SP) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <h1>Nhật ký thao tác ({total})</h1>
      <p className="muted">Ai làm gì, lúc nào, với đối tượng nào, thay đổi gì (trước → sau) và lý do. Thông tin xác thực luôn được che.</p>
      <Form action="/quan-tri/nhat-ky" className="card grid gap-2 sm:grid-cols-4">
        <select name="action" defaultValue={sp.action ?? ""} className="input">
          <option value="">Mọi thao tác</option>
          {ACTION_GROUPS.map((g) => <option key={g.key} value={`${g.key}.`}>{g.label}</option>)}
        </select>
        <input name="actor" defaultValue={sp.actor ?? ""} placeholder="ID đăng nhập người thao tác" className="input" />
        <input name="entityId" defaultValue={sp.entityId ?? ""} placeholder="Mã đối tượng (bấm tên đối tượng ở bảng để lọc)" className="input" />
        <div className="flex gap-2"><SubmitButton className="btn btn-primary">Lọc</SubmitButton><Link href="/quan-tri/nhat-ky" className="btn">Xóa lọc</Link></div>
      </Form>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Thời gian</th><th>Người</th><th>Thao tác</th><th>Đối tượng</th><th>Lý do</th><th>Chi tiết</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap text-xs">{fmtDateTime(r.at)}</td>
                <td className="text-xs">{r.actorId ? am.get(r.actorId) ?? r.actorId : "—"}</td>
                <td className="text-sm"><span className={`al-act ${actionTone(r.action)}`}>{actionLabel(r.action)}</span><div className="font-mono text-[10px] text-[var(--shell-muted)]" title="Mã thao tác">{r.action}</div></td>
                <td className="text-xs"><span className="text-[var(--shell-muted)]">{ENTITY_LABEL[r.entityType] ?? r.entityType}</span>{r.entityId && <><br /><Link href={`?entityId=${r.entityId}`} title="Lọc mọi thao tác trên đối tượng này" className="font-semibold">{names.get(r.entityId) ?? `${r.entityId.slice(0, 12)}…`}</Link></>}</td>
                <td className="text-xs">{r.reason}</td>
                <td className="max-w-md text-xs">
                  {r.big > 0 && <a href={`/api/admin/audit/${r.id}`} className="text-brand-700">⬇ Tải JSON (dữ liệu lớn)</a>}
                  {(r.before || r.after) && (
                    <details><summary className="cursor-pointer text-brand-700">Xem thay đổi</summary>
                      <table className="al-diff">
                        <thead><tr><th>Mục</th>{r.before != null && <th>Trước</th>}<th>{r.before != null ? "Sau" : "Nội dung"}</th></tr></thead>
                        <tbody>{diffRows(r.before, r.after, r.action).map((d) => {
                          const ch = d.both ? listChange(d.key, d.before, d.after, names) : null;
                          return ch
                            ? <tr key={d.key}><td>{d.label}</td><td colSpan={2} className="al-new">{ch}</td></tr>
                            : <tr key={d.key}><td>{d.label}</td>{r.before != null && <td className="al-old">{d.before === undefined ? "" : fmtValue(d.key, d.before, names)}</td>}<td className={r.before != null ? "al-new" : ""}>{d.after === undefined ? "" : fmtValue(d.key, d.after, names)}</td></tr>;
                        })}
                        {!diffRows(r.before, r.after, r.action).length && <tr><td colSpan={3} className="text-[var(--shell-muted)]">Không có thay đổi nội dung (chỉ lưu lại như cũ)</td></tr>}</tbody>
                      </table>
                    </details>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center gap-2 text-sm">
        {page > 1 && <Link className="btn btn-sm" href={`?${qs({ page: String(page - 1) })}`}>← Mới hơn</Link>}
        <span>Trang {page}/{Math.max(1, Math.ceil(total / take))}</span>
        {page * take < total && <Link className="btn btn-sm" href={`?${qs({ page: String(page + 1) })}`}>Cũ hơn →</Link>}
      </div>
    </>
  );
}
