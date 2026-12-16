import Link from "next/link";
import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { canExcel, requireActor } from "@/lib/auth";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";
import { canSeeOverview } from "@/server/services/access";
import { periodReport, reportPeriods } from "@/server/services/reports";
import { PeriodPicker } from "./parts";
import { pickMuc } from "./sections";
import { MUC } from "./muc";

export type SP = { periodId?: string; status?: string; q?: string; muc?: string };

/** Kết quả đánh giá theo phạm vi xem — 4 giải (Tập thể Công trình · Tập thể Phòng/Ban · Cá nhân Công trình · Cá nhân Phòng/Ban): tóm tắt + bảng chi tiết */
export async function ReportView({ sp, slug }: { sp: SP; slug?: string }) {
  const a = await guard(requireActor());
  if (!(await canSeeOverview(a))) redirect("/huong-dan");
  const base = slug ? `/bao-cao/${slug}` : "/bao-cao";
  const periods = await reportPeriods(a);
  const pid = sp.periodId && periods.some((p) => p.id === sp.periodId) ? sp.periodId : (periods.find((p) => p.status === "OPEN") ?? periods[0])?.id;
  if (!pid) return <><h1>Kết quả đánh giá</h1><div className="card text-sm text-[var(--shell-muted)]">Chưa có đợt xét nào đã mở.</div></>;
  const r = await guard(periodReport(a, pid));
  const q = (sp.q ?? "").trim().toLowerCase();
  const filtered = !!(sp.status || q);
  const keep = (status: string, ...names: (string | null | undefined)[]) => (!sp.status || status === sp.status) && (!q || names.some((n) => (n ?? "").toLowerCase().includes(q)));
  const scope = r.all ? "Toàn công ty" : [...(r.units?.assigned ? [`${r.units.assigned} CBNV được phân công`] : []), ...(r.units?.sites ?? []).map((s) => `${s.code} – ${s.name}`), ...(r.units?.blocks ?? []).map((b) => b.name)].join(" · ");
  // Vào từ menu (/bao-cao/<mục>): đúng mục đó, kể cả khi đợt chưa có phiếu của mục
  const fixed = slug ? MUC.find((m) => m.slug === slug) ?? null : null;
  const cur = fixed ?? pickMuc(MUC, r, sp.muc);

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="!mb-1">Kết quả đánh giá{cur ? ` · ${cur.no}. ${cur.title.replace(/^KQĐG /, "")}` : ""}</h1>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[var(--shell-muted)]"><span className="font-semibold text-[var(--shell-ink)]">{r.period.name}</span><span className={`badge ${PERIOD_STATUS[r.period.status].cls}`}>{PERIOD_STATUS[r.period.status].label}</span><span>Phạm vi: <b className="text-[var(--shell-ink)]">{scope}</b></span></p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {periods.length > 1 && <PeriodPicker periods={periods} value={pid} action={base} />}
          {canExcel(a) && <a className="btn btn-primary btn-sm no-underline" href={`/api/reports/export?periodId=${pid}`}>⬇ Xuất Excel</a>}
        </div>
      </header>

      {/* Phần trên: tóm tắt (số liệu chính, biểu đồ) · phần dưới: bảng kết quả chi tiết có lọc */}
      {cur && cur.has(r) && <cur.Overview r={r} pid={pid} keep={keep} />}

      {cur && cur.has(r) && (
        <div className="card flex flex-wrap items-end gap-3 !py-3">
          <form action={base} className="flex flex-1 flex-wrap items-end gap-2 text-sm">
            <input type="hidden" name="periodId" value={pid} />{!slug && <input type="hidden" name="muc" value={cur.key} />}
            <label><span className="label">Trạng thái</span><select name="status" defaultValue={sp.status ?? ""} className="input !w-auto"><option value="">Tất cả</option>{Object.entries(EVAL_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select></label>
            <label className="min-w-56 flex-1"><span className="label">Tìm kiếm</span><input name="q" defaultValue={sp.q ?? ""} className="input" placeholder="Họ tên, cụm, chức danh, Khối / phòng ban…" /></label>
            <button className="btn btn-primary">Lọc</button>
            {filtered && <Link href={`/bao-cao/${cur.slug}?periodId=${pid}`} className="btn">Xoá lọc</Link>}
          </form>
        </div>
      )}

      {cur && cur.has(r) ? <cur.Report r={r} pid={pid} keep={keep} />
        : <div className="card text-sm text-[var(--shell-muted)]">{cur ? `${cur.no}. ${cur.title}: đợt này chưa có phiếu trong phạm vi của bạn.` : "Đợt này chưa có phiếu đánh giá trong phạm vi của bạn."}</div>}
    </div>
  );
}
