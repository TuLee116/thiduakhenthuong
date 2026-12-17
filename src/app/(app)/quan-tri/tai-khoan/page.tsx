import { SubmitButton } from "@/components/submit-button";
import Form from "next/form";
import { deptLabel } from "@/server/services/org";
import { sortByGrade } from "@/lib/text";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { requireAdmin } from "@/lib/auth";
import { adminPage } from "@/lib/page";
import { env } from "@/lib/env";
import { accountWhere, listAccounts, ACCOUNT_STATUS_LABEL, type AccountStatus } from "@/server/services/accounts";
import { ROLE_LABEL, fmtDateTime } from "@/lib/labels";
import { BulkBar, BulkProvider, PageCheck, RowCheck } from "./bulk";
import AccountActions from "./actions";
import WorkEditor from "./work-editor";
import NewAccount from "./new-account";
import { ProfileEditor, ProfileOptions } from "./profile-editor";
import { noteWithoutNdg } from "@/lib/note";

type SP = Record<string, string | undefined>;
/** Ghi chú hiển thị: đã có phân công thì bỏ đoạn “NĐG: …” (trùng dòng Người đánh giá) */
const shownNote = (u: { note: string | null; evaluators: unknown[] }) => (u.evaluators.length ? noteWithoutNdg(u.note) : (u.note ?? ""));
const statusCls: Record<AccountStatus, string> = {
  NOT_ISSUED: "bg-slate-100 text-slate-700",
  TEMP_VALID: "bg-amber-100 text-amber-800",
  TEMP_EXPIRED: "bg-red-100 text-red-700",
  CHANGED: "bg-emerald-100 text-emerald-800",
};

export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  const a = await adminPage(requireAdmin());
  if (!a) return null;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  // 2 tab: Tài khoản đánh giá (mặc định, đăng nhập được) · CBNV được đánh giá (chỉ danh sách)
  const tab = sp.tab === "cbnv" || sp.evaluator === "0" ? "cbnv" : "eval";
  const filter = { search: sp.q || undefined, departmentId: sp.departmentId || undefined, status: ((tab === "eval" && sp.status) || undefined) as AccountStatus | undefined, active: sp.active || undefined, login: (tab === "eval" && sp.login) || undefined, demo: sp.demo || undefined, evaluator: tab === "cbnv" ? "0" : "1" };
  const [data, depts, positions, grades, locs, sites, nEval, nCbnv] = await Promise.all([
    listAccounts(a, { ...filter, page }),
    prisma.department.findMany({ where: { active: true }, orderBy: [{ isDirect: "desc" }, { name: "asc" }], include: { block: true } }),
    prisma.position.findMany({ where: { active: true }, include: { defaultGrade: true }, orderBy: { name: "asc" } }).then(sortByGrade),
    prisma.grade.findMany({ where: { active: true }, orderBy: [{ level: "desc" }, { code: "asc" }] }),
    prisma.location.findMany({ where: { active: true }, orderBy: [{ type: "desc" }, { name: "asc" }] }),
    prisma.site.findMany({ where: { active: true }, orderBy: { name: "asc" }, include: { projects: { orderBy: { order: "asc" } } } }),
    prisma.user.count({ where: accountWhere({ ...filter, evaluator: "1" }) }),
    prisma.user.count({ where: accountWhere({ ...filter, evaluator: "0" }) }),
  ]);
  const evaluatorOpts = await prisma.user.findMany({ where: { evaluator: true, active: true, deletedAt: null, isDemo: sp.demo === "1" }, select: { id: true, fullName: true, titleText: true, position: { select: { name: true } }, department: { select: { name: true } } }, orderBy: { fullName: "asc" } });
  const workSites = sites.filter((x) => x.isDemo === (sp.demo === "1")).map((x) => ({ id: x.id, code: x.code, name: x.name, projects: x.projects.map((p) => ({ id: p.id, code: p.code, name: p.name })) }));
  const qs = (extra: SP) => new URLSearchParams(Object.entries({ ...sp, ...extra }).filter(([, v]) => v) as [string, string][]).toString();
  // Phạm vi phân quyền: chỉ phòng ban cùng loại dữ liệu (thật / mô phỏng) với danh sách đang xem, nhóm theo khối
  const [unitSites, unitBlocks] = await Promise.all([
    prisma.site.findMany({ where: { active: true, isDemo: sp.demo === "1" }, orderBy: { code: "asc" } }),
    prisma.block.findMany({ where: { active: true, isDemo: sp.demo === "1" }, orderBy: { code: "asc" } }),
  ]);
  const units = [...unitSites.map((x) => ({ key: `SITE:${x.id}`, name: `${x.code} – ${x.name}`, kind: "SITE" as const })), ...unitBlocks.map((x) => ({ key: `BLOCK:${x.id}`, name: x.name, kind: "BLOCK" as const }))];
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1>Tài khoản</h1>
        <div className="flex gap-2">
          <NewAccount
            domain={env.companyDomain}
            positions={positions.map((x) => ({ id: x.id, label: x.name, group: x.defaultGrade ? `Cấp ${x.defaultGrade.code}` : "Khác", parent: x.defaultGradeId ?? undefined, roles: x.defaultRoles }))}
            grades={grades.map((x) => ({ id: x.id, label: x.code === x.name ? x.code : `${x.code} – ${x.name}` }))}
            depts={depts.map((x) => ({ id: x.id, label: deptLabel(x), group: x.block.name }))}
            locs={locs.map((x) => ({ id: x.id, label: x.name, group: x.type === "OFFICE" ? "Văn phòng" : "Khu vực công trình" }))}
            sites={sites.map((x) => ({ id: x.id, label: x.name, parent: x.locationId }))}
            projects={sites.flatMap((x) => x.projects.map((p) => ({ id: p.id, label: `${p.code} – ${p.name}`, parent: x.id })))}
          />
          <Link href="/quan-tri/nhap-excel" className="btn">Nhập từ Excel</Link>
        </div>
      </div>
      <p className="muted">Mật khẩu chỉ lưu dạng băm Argon2id — không ai (kể cả quản trị) xem hoặc xuất được. <b>Tài khoản mới: lần đầu đăng nhập chỉ nhập ID, để trống mật khẩu, rồi tự đặt mật khẩu</b> (không cần mã tạm). Mã tạm chỉ dùng khi CBNV <b>quên mật khẩu</b>: “Cấp mã tạm (quên MK)” (mọi phiên của người đó bị thu hồi).</p>
      <div className="flex flex-wrap gap-1 border-b border-[var(--shell-line)]">
        {([["eval", "Tài khoản đánh giá", nEval], ["cbnv", "CBNV được đánh giá", nCbnv]] as const).map(([k, label, n]) => (
          <Link key={k} href={`/quan-tri/tai-khoan?${qs({ tab: k === "cbnv" ? "cbnv" : "", evaluator: "", page: "" })}`} className={`-mb-px rounded-t-lg border px-4 py-2 text-sm font-semibold no-underline ${tab === k ? "border-[var(--shell-line)] border-b-transparent bg-[var(--card-bg,white)] text-slate-900 dark:text-white" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {label} <span className="ml-1 rounded-full bg-slate-100 px-2 text-xs font-normal text-slate-600 dark:bg-slate-800 dark:text-slate-300">{n}</span>
          </Link>
        ))}
      </div>
      <ProfileOptions value={{
        domain: env.companyDomain,
        positions: positions.map((x) => ({ id: x.id, label: x.name, group: x.defaultGrade ? `Cấp ${x.defaultGrade.code}` : "Khác" })),
        grades: grades.map((x) => ({ id: x.id, label: x.code === x.name ? x.code : `${x.code} – ${x.name}` })),
        depts: depts.map((x) => ({ id: x.id, label: deptLabel(x), group: x.block.name })),
        evaluators: evaluatorOpts.map((x) => ({ id: x.id, label: x.fullName, group: `${x.titleText || x.position.name} · ${x.department.name}` })),
      }}>
      <BulkProvider>
      <Form action="/quan-tri/tai-khoan" className="card grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-[1.6fr_repeat(5,minmax(0,1fr))]">
        <input name="q" defaultValue={sp.q ?? ""} placeholder="Họ tên / ID đăng nhập" className="input" />
        <select name="departmentId" defaultValue={sp.departmentId ?? ""} className="input"><option value="">Tất cả phòng ban</option>{depts.filter((d) => d.isDemo === (sp.demo === "1")).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        {tab === "eval" && <select name="status" defaultValue={sp.status ?? ""} className="input"><option value="">Mật khẩu: tất cả</option>{Object.entries(ACCOUNT_STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        <select name="active" defaultValue={sp.active ?? ""} className="input"><option value="">Hoạt động & khóa</option><option value="1">Đang hoạt động</option><option value="0">Đang khóa</option></select>
        {tab === "eval" && <select name="login" defaultValue={sp.login ?? ""} className="input"><option value="">Đăng nhập: tất cả</option><option value="never">Chưa đăng nhập lần nào</option><option value="ever">Đã đăng nhập</option></select>}
        {tab === "cbnv" && <input type="hidden" name="tab" value="cbnv" />}
        <select name="demo" defaultValue={sp.demo ?? ""} className="input"><option value="">Tài khoản thật</option><option value="1">Tài khoản mô phỏng</option></select>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3 xl:col-span-6"><SubmitButton className="btn btn-primary">Lọc</SubmitButton><Link className="btn" href={tab === "cbnv" ? "/quan-tri/tai-khoan?tab=cbnv" : "/quan-tri/tai-khoan"}>Xóa lọc</Link></div>
      </Form>
      <BulkBar total={data.total} filter={filter} />
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th className="w-8"><PageCheck ids={data.rows.map((u) => u.id)} /></th><th className="w-10 text-right">STT</th><th>Họ tên</th><th>Chức vụ</th><th>Cấp bậc</th><th>Phòng ban</th><th>Vai trò</th><th>Mật khẩu</th><th>Lịch sử đăng nhập</th><th>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((u, i) => (
              <tr key={u.id} className={u.active ? "" : "opacity-60"}>
                <td><RowCheck id={u.id} label={u.fullName} /></td>
                <td className="text-right tabular-nums text-slate-500">{data.offset + i + 1}</td>
                <td>
                  <div className="font-medium">{u.fullName}{!u.active && <span className="badge ml-1 bg-red-100 text-red-700">Khóa</span>}{u.evaluator && <span className="badge ml-1 bg-emerald-100 text-emerald-800" title="Được đăng nhập">Đánh giá</span>}</div>
                  <div className="text-xs text-slate-500">{u.email ?? <i>Chưa có email</i>}</div>
                  {u.evaluators.length > 0 && <div className="mt-0.5 max-w-56 text-xs text-indigo-700">Người đánh giá: {u.evaluators.map((x) => x.name).join(", ")}</div>}
                  {shownNote(u) && <div className="mt-0.5 max-w-56 text-xs italic text-slate-500">{shownNote(u)}</div>}
                </td>
                <td className="text-sm">{u.position}</td>
                <td className="text-sm">{u.grade}</td>
                <td className="text-sm">{u.department}<div className="text-xs text-slate-500">{u.location}</div><WorkEditor userId={u.id} name={u.fullName} work={u.work} sites={workSites} /></td>
                <td className="text-xs">{u.roles.map((r) => ROLE_LABEL[r]).join(", ") || "CBNV"}</td>
                <td>{!u.evaluator ? <span className="text-xs text-slate-400">Không đăng nhập</span> : <><span className={`badge ${statusCls[u.status]}`}>{ACCOUNT_STATUS_LABEL[u.status]}</span></>}{u.evaluator && u.status === "TEMP_VALID" && <div className="text-xs text-slate-500">đến {fmtDateTime(u.tempPasswordExpires)}</div>}</td>
                <td className="text-xs">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : <span className="text-slate-400">Chưa đăng nhập</span>}</td>
                <td><AccountActions user={JSON.parse(JSON.stringify(u))} units={units} lead={<ProfileEditor user={{ id: u.id, fullName: u.fullName, email: u.email, positionId: u.positionId, gradeId: u.gradeId, departmentId: u.departmentId, note: shownNote(u) || null, evaluatorIds: u.evaluators.map((x) => x.id) }} />} /></td>
              </tr>
            ))}
            {!data.rows.length && <tr><td colSpan={10} className="text-center text-slate-500">Không có tài khoản phù hợp.</td></tr>}
          </tbody>
        </table>
      </div>
      </BulkProvider>
      </ProfileOptions>
      {data.pages > 1 && (
        <div className="flex items-center gap-2 text-sm">
          {page > 1 && <Link className="btn btn-sm" href={`?${qs({ page: String(page - 1) })}`}>← Trước</Link>}
          <span>Trang {page}/{data.pages}</span>
          {page < data.pages && <Link className="btn btn-sm" href={`?${qs({ page: String(page + 1) })}`}>Sau →</Link>}
        </div>
      )}
    </>
  );
}
