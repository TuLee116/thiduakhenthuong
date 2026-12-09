import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import { loginId, normalizeEmail } from "@/lib/email";
import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/labels";

type SP = Record<string, string | undefined>;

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
  const [rows, total] = await Promise.all([prisma.auditLog.findMany({ where, orderBy: { at: "desc" }, skip: (page - 1) * take, take }), prisma.auditLog.count({ where })]);
  const actors = await prisma.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId).filter(Boolean) as string[])] } }, select: { id: true, code: true, email: true, fullName: true } });
  const am = new Map(actors.map((a) => [a.id, `${a.fullName} (${a.email ? loginId(a.email) : a.code})`]));
  const qs = (extra: SP) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  return (
    <>
      <h1>Nhật ký thao tác ({total})</h1>
      <p className="muted">Ghi người thao tác, thời gian, giá trị trước/sau và lý do. Thông tin xác thực luôn được che.</p>
      <Form action="/quan-tri/nhat-ky" className="card grid gap-2 sm:grid-cols-4">
        <select name="action" defaultValue={sp.action ?? ""} className="input">
          <option value="">Mọi thao tác</option>
          {["auth", "account", "import", "period", "criteria", "evaluation", "evidence", "report", "org"].map((x) => <option key={x} value={x}>{x}.*</option>)}
        </select>
        <input name="actor" defaultValue={sp.actor ?? ""} placeholder="ID đăng nhập người thao tác" className="input" />
        <input name="entityId" defaultValue={sp.entityId ?? ""} placeholder="ID đối tượng (hồ sơ, đợt…)" className="input" />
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
                <td className="font-mono text-xs">{r.action}</td>
                <td className="text-xs">{r.entityType}{r.entityId && <><br /><Link href={`?entityId=${r.entityId}`} className="font-mono">{r.entityId.slice(0, 12)}…</Link></>}</td>
                <td className="text-xs">{r.reason}</td>
                <td className="max-w-md text-xs">
                  {(r.before || r.after) && (
                    <details><summary className="cursor-pointer text-brand-700">Xem</summary>
                      {r.before != null && <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-red-50 p-1">Trước: {JSON.stringify(r.before, null, 1)}</pre>}
                      {r.after != null && <pre className="mt-1 max-h-48 overflow-auto whitespace-pre-wrap rounded bg-emerald-50 p-1">Sau: {JSON.stringify(r.after, null, 1)}</pre>}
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
