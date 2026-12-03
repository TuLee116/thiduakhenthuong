"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox, UserPicker } from "@/components/client";
import { EVAL_STATUS, PERIOD_STATUS } from "@/lib/labels";

type Opt = { id: string; label: string; group?: string; parent?: string; kind?: string };
type Rule = { name: string; priority: number; employeeId: string | null; departmentId: string | null; locationId: string | null; siteId: string | null; positionId: string | null; reviewerIds: string[]; finalizerId: string };
type Asg = { departmentId: string; evaluatorId: string; finalizerId: string };
type Period = {
  id: string; code: string; name: string; status: keyof typeof PERIOD_STATUS; version: number; isDemo: boolean;
  startDate: string; endDate: string; submitDeadline: string;
  individualVersionIds: string[]; departmentVersionId: string | null; deptFinalizerId: string | null;
  audience: { departmentIds?: string[]; locationIds?: string[]; positionIds?: string[] };
  gradingRules: { label: string; minPercent: number }[];
  awardRules: { title: string; kind: "INDIVIDUAL" | "DEPARTMENT"; minPercent: number; classifications?: string[] }[];
  deptAggregation: { individualWeight: number };
  routeRules: Rule[]; deptAssignments: Asg[];
};
type Issue = { severity: "error" | "warning"; message: string; ref?: string };

const d10 = (s: string) => s.slice(0, 10);

export default function PeriodConfig(props: { period: Period; labels: Record<string, string>; counts: Record<string, number>; versions: Opt[]; depts: Opt[]; locs: Opt[]; sites: Opt[]; positions: Opt[] }) {
  const router = useRouter();
  const p = props.period;
  const draft = p.status === "DRAFT";
  const [labels, setLabels] = useState(props.labels);
  const [g, setG] = useState({ code: p.code, name: p.name, startDate: d10(p.startDate), endDate: d10(p.endDate), submitDeadline: d10(p.submitDeadline), isDemo: p.isDemo });
  const [aud, setAud] = useState(p.audience ?? {});
  const [iv, setIv] = useState<string[]>(p.individualVersionIds);
  const [dv, setDv] = useState<string | null>(p.departmentVersionId);
  const [grading, setGrading] = useState(p.gradingRules);
  const [awards, setAwards] = useState(p.awardRules);
  const [w, setW] = useState(p.deptAggregation?.individualWeight ?? 0);
  const [rules, setRules] = useState<Rule[]>(p.routeRules);
  const [asg, setAsg] = useState<Asg[]>(p.deptAssignments);
  const [issues, setIssues] = useState<{ ok: boolean; employeeCount: number; issues: Issue[] } | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lab = (id: string | null) => (id ? labels[id] ?? id : null);
  const remember = (id: string | null, l: string | null) => id && l && setLabels((s) => ({ ...s, [id]: l }));

  async function run(fn: () => Promise<unknown>, ok: string) {
    setBusy(true); setErr(null); setMsg(null);
    try { await fn(); setMsg(ok); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const saveGeneral = () => {
    let reason: string | undefined;
    if (!draft) { const r = window.prompt("Đợt đang mở — lý do sửa cấu hình:"); if (!r?.trim()) return; reason = r; }
    return run(() => api(`/api/admin/periods/${p.id}`, {
      method: "PUT",
      body: {
        version: p.version, reason,
        data: {
          ...g, submitDeadline: `${g.submitDeadline}T23:59:59+07:00`, individualVersionIds: iv, departmentVersionId: dv, audience: aud,
          gradingRules: grading.map((x) => ({ ...x, minPercent: Number(x.minPercent) })),
          awardRules: awards.map((x) => ({ ...x, minPercent: Number(x.minPercent), classifications: x.classifications?.filter(Boolean) })),
          deptAggregation: { individualWeight: Number(w) }, deptFinalizerId: p.deptFinalizerId,
        },
      },
    }), "Đã lưu cấu hình đợt");
  };
  const saveRules = () => run(() => api(`/api/admin/periods/${p.id}/routes`, { method: "PUT", body: rules.map((r) => ({ ...r, reviewerIds: r.reviewerIds.filter(Boolean) })) }), "Đã lưu tuyến duyệt");
  const saveAsg = () => run(() => api(`/api/admin/periods/${p.id}/dept-assignments`, { method: "PUT", body: asg.filter((a) => a.evaluatorId && a.finalizerId) }), "Đã lưu phân công phiếu phòng ban");
  const validate = () => run(async () => setIssues(await api(`/api/admin/periods/${p.id}/validate`)), "Đã kiểm tra cấu hình");
  const action = (a: "open" | "close" | "publish", q: string) => window.confirm(q) && run(() => api(`/api/admin/periods/${p.id}/action`, { body: { action: a } }), "Đã thực hiện");

  const multi = (title: string, opts: Opt[], val: string[] = [], set: (v: string[]) => void) => (
    <div>
      <div className="label">{title} <span className="text-slate-400">(bỏ trống = tất cả)</span></div>
      <div className="grid max-h-40 grid-cols-1 gap-0.5 overflow-auto rounded border border-slate-200 p-1 text-xs sm:grid-cols-2">
        {opts.map((o) => <label key={o.id} className="flex gap-1"><input type="checkbox" disabled={!draft} checked={val.includes(o.id)} onChange={(e) => set(e.target.checked ? [...val, o.id] : val.filter((x) => x !== o.id))} />{o.label}</label>)}
      </div>
    </div>
  );
  const sel = (val: string | null, opts: Opt[], on: (v: string | null) => void, all = "— Mọi —") => (
    <select className="input" disabled={!draft} value={val ?? ""} onChange={(e) => on(e.target.value || null)}>
      <option value="">{all}</option>{opts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
  const updRule = (i: number, patch: Partial<Rule>) => setRules(rules.map((r, k) => (k === i ? { ...r, ...patch } : r)));
  const total = Object.values(props.counts).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1>{p.name}</h1>
        <span className={`badge ${PERIOD_STATUS[p.status].cls}`}>{PERIOD_STATUS[p.status].label}</span>
        {p.isDemo && <span className="badge bg-amber-100 text-amber-800">MINH HỌA</span>}
      </div>
      {total > 0 && (
        <div className="flex flex-wrap gap-2 text-sm">
          <span>{total} hồ sơ/phiếu:</span>
          {Object.entries(props.counts).map(([s, n]) => <span key={s} className={`badge ${EVAL_STATUS[s as keyof typeof EVAL_STATUS].cls}`}>{EVAL_STATUS[s as keyof typeof EVAL_STATUS].label}: {n}</span>)}
          <a href={`/bao-cao?periodId=${p.id}`}>Xem tiến độ →</a>
        </div>
      )}
      <ErrorBox error={err} />
      {msg && !err && <div className="ok">{msg}</div>}

      <section className="card space-y-3">
        <h2>1. Thông tin chung</h2>
        {!draft && <p className="muted">Đợt đã mở: chỉ sửa được tên, ngày kết thúc, hạn nộp, ngưỡng xếp loại và danh hiệu (có lý do, ghi nhật ký). Đối tượng, bộ tiêu chí, tuyến đã được chụp vào từng hồ sơ.</p>}
        <div className="grid gap-2 sm:grid-cols-6">
          <div><label className="label">Mã</label><input className="input" disabled={!draft} value={g.code} onChange={(e) => setG({ ...g, code: e.target.value })} /></div>
          <div className="sm:col-span-2"><label className="label">Tên</label><input className="input" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} /></div>
          <div><label className="label">Bắt đầu</label><input type="date" className="input" disabled={!draft} value={g.startDate} onChange={(e) => setG({ ...g, startDate: e.target.value })} /></div>
          <div><label className="label">Kết thúc</label><input type="date" className="input" value={g.endDate} onChange={(e) => setG({ ...g, endDate: e.target.value })} /></div>
          <div><label className="label">Hạn nộp</label><input type="date" className="input" value={g.submitDeadline} onChange={(e) => setG({ ...g, submitDeadline: e.target.value })} /></div>
        </div>
        <h3>Đối tượng</h3>
        <div className="grid gap-3 md:grid-cols-3">
          {multi("Phòng ban", props.depts, aud.departmentIds, (v) => setAud({ ...aud, departmentIds: v }))}
          {multi("Văn phòng / Khu vực", props.locs, aud.locationIds, (v) => setAud({ ...aud, locationIds: v }))}
          {multi("Chức danh", props.positions, aud.positionIds, (v) => setAud({ ...aud, positionIds: v }))}
        </div>
        <h3>Bộ tiêu chí (khóa khi mở đợt)</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {multi("Bộ tiêu chí cá nhân — mỗi CBNV phải khớp đúng 1 bộ theo chức danh/cấp bậc", props.versions.filter((v) => v.kind === "INDIVIDUAL"), iv, setIv)}
          <div><div className="label">Bộ tiêu chí tập thể phòng ban</div>{sel(dv, props.versions.filter((v) => v.kind === "DEPARTMENT"), setDv, "— Không chấm phiếu phòng ban —")}</div>
        </div>
        <h3>Ngưỡng xếp loại (% thang điểm)</h3>
        <div className="space-y-1">
          {grading.map((r, i) => (
            <div key={i} className="flex gap-2">
              <input className="input max-w-48" value={r.label} onChange={(e) => setGrading(grading.map((x, k) => (k === i ? { ...x, label: e.target.value } : x)))} />
              <span className="self-center text-sm">≥</span>
              <input className="input max-w-24" type="number" value={r.minPercent} onChange={(e) => setGrading(grading.map((x, k) => (k === i ? { ...x, minPercent: Number(e.target.value) } : x)))} />
              <span className="self-center text-sm">%</span>
              <button className="btn btn-sm" onClick={() => setGrading(grading.filter((_, k) => k !== i))}>✕</button>
            </div>
          ))}
          <button className="btn btn-sm" onClick={() => setGrading([...grading, { label: "", minPercent: 0 }])}>+ Ngưỡng</button>
        </div>
        <h3>Điều kiện danh hiệu</h3>
        <div className="space-y-1">
          {awards.map((r, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-12">
              <input className="input sm:col-span-4" placeholder="Danh hiệu" value={r.title} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, title: e.target.value } : x)))} />
              <select className="input sm:col-span-2" value={r.kind} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, kind: e.target.value as "INDIVIDUAL" } : x)))}><option value="INDIVIDUAL">Cá nhân</option><option value="DEPARTMENT">Tập thể</option></select>
              <input className="input sm:col-span-2" type="number" placeholder="% tối thiểu" value={r.minPercent} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, minPercent: Number(e.target.value) } : x)))} />
              <input className="input sm:col-span-3" placeholder="Xếp loại yêu cầu (cách dấu phẩy)" value={(r.classifications ?? []).join(", ")} onChange={(e) => setAwards(awards.map((x, k) => (k === i ? { ...x, classifications: e.target.value.split(",").map((s) => s.trim()) } : x)))} />
              <button className="btn btn-sm" onClick={() => setAwards(awards.filter((_, k) => k !== i))}>✕</button>
            </div>
          ))}
          <button className="btn btn-sm" onClick={() => setAwards([...awards, { title: "", kind: "INDIVIDUAL", minPercent: 80 }])}>+ Danh hiệu</button>
        </div>
        <h3>Điểm tập thể</h3>
        <label className="flex flex-wrap items-center gap-2 text-sm">Tỷ lệ bình quân điểm cá nhân đưa vào điểm phòng ban:
          <input className="input max-w-24" type="number" min={0} max={1} step={0.05} disabled={!draft} value={w} onChange={(e) => setW(Number(e.target.value))} />
          <span className="text-slate-500">(0 = không đưa; 0,3 = 70% tập thể + 30% bình quân cá nhân đã chốt)</span>
        </label>
        <button className="btn btn-primary" disabled={busy} onClick={saveGeneral}>Lưu thông tin đợt</button>
      </section>

      <section className="card space-y-3">
        <h2>2. Tuyến duyệt hồ sơ cá nhân ({rules.length} quy tắc)</h2>
        <p className="muted">Mỗi CBNV đi theo quy tắc <b>cụ thể nhất</b> khớp với mình: cá nhân (đầu mối kiêm nhiệm) &gt; công trình &gt; nơi bố trí &gt; phòng ban &gt; chức danh; trùng mức thì ưu tiên cao hơn. Cấp duyệt nối tiếp theo thứ tự (BCH → Trưởng phòng) hoặc chỉ 1 người duyệt chính. Người chốt luôn là bước cuối.</p>
        <div className="space-y-2">
          {rules.map((r, i) => (
            <details key={i} className="rounded border border-slate-200 p-2">
              <summary className="cursor-pointer text-sm">
                <b>{r.name || "(chưa đặt tên)"}</b> — {r.reviewerIds.length ? r.reviewerIds.map((x, k) => `C${k + 1}: ${lab(x)}`).join(" → ") : "Không qua cấp duyệt"} → Chốt: {lab(r.finalizerId) ?? "?"}
              </summary>
              <div className="mt-2 grid gap-2 sm:grid-cols-6">
                <div className="sm:col-span-3"><label className="label">Tên quy tắc</label><input className="input" disabled={!draft} value={r.name} onChange={(e) => updRule(i, { name: e.target.value })} /></div>
                <div><label className="label">Ưu tiên</label><input className="input" type="number" disabled={!draft} value={r.priority} onChange={(e) => updRule(i, { priority: Number(e.target.value) })} /></div>
                <div className="sm:col-span-2"><label className="label">CBNV cụ thể (đầu mối)</label>{draft ? <UserPicker value={r.employeeId} label={lab(r.employeeId)} onChange={(id, l) => { remember(id, l); updRule(i, { employeeId: id }); }} /> : <div className="text-sm">{lab(r.employeeId) ?? "—"}</div>}</div>
                <div className="sm:col-span-2"><label className="label">Phòng ban</label>{sel(r.departmentId, props.depts, (v) => updRule(i, { departmentId: v }))}</div>
                <div className="sm:col-span-2"><label className="label">Văn phòng / Khu vực</label>{sel(r.locationId, props.locs, (v) => updRule(i, { locationId: v }))}</div>
                <div className="sm:col-span-2"><label className="label">Cụm công trình</label>{sel(r.siteId, props.sites, (v) => updRule(i, { siteId: v }))}</div>
                <div className="sm:col-span-2"><label className="label">Chức danh</label>{sel(r.positionId, props.positions, (v) => updRule(i, { positionId: v }))}</div>
                <div className="space-y-1 sm:col-span-4">
                  <label className="label">Các cấp duyệt (theo thứ tự)</label>
                  {r.reviewerIds.map((rid, k) => (
                    <div key={k} className="flex items-center gap-2 text-sm">
                      <span>Cấp {k + 1}:</span>
                      {draft ? <UserPicker value={rid || null} label={lab(rid)} onChange={(id, l) => { remember(id, l); updRule(i, { reviewerIds: r.reviewerIds.map((x, j) => (j === k ? id ?? "" : x)) }); }} /> : <span>{lab(rid)}</span>}
                      {draft && <button className="btn btn-sm" onClick={() => updRule(i, { reviewerIds: r.reviewerIds.filter((_, j) => j !== k) })}>✕</button>}
                    </div>
                  ))}
                  {draft && r.reviewerIds.length < 5 && <button className="btn btn-sm" onClick={() => updRule(i, { reviewerIds: [...r.reviewerIds, ""] })}>+ Cấp duyệt</button>}
                </div>
                <div className="sm:col-span-2"><label className="label">Người chốt</label>{draft ? <UserPicker value={r.finalizerId || null} label={lab(r.finalizerId)} onChange={(id, l) => { remember(id, l); updRule(i, { finalizerId: id ?? "" }); }} /> : <div className="text-sm">{lab(r.finalizerId)}</div>}</div>
                {draft && <div className="sm:col-span-6"><button className="btn btn-sm text-red-600" onClick={() => setRules(rules.filter((_, k) => k !== i))}>Xóa quy tắc</button></div>}
              </div>
            </details>
          ))}
        </div>
        {draft && (
          <div className="flex gap-2">
            <button className="btn" onClick={() => setRules([...rules, { name: "Quy tắc mới", priority: 0, employeeId: null, departmentId: null, locationId: null, siteId: null, positionId: null, reviewerIds: [""], finalizerId: "" }])}>+ Quy tắc</button>
            <button className="btn btn-primary" disabled={busy} onClick={saveRules}>Lưu tuyến duyệt</button>
          </div>
        )}
      </section>

      {dv && (
        <section className="card space-y-3">
          <h2>3. Phân công phiếu phòng ban</h2>
          <p className="muted">BĐH chức năng chấm phiếu tập thể của phòng ban thuộc phạm vi, sau đó chuyển người có thẩm quyền chốt.</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Phòng ban</th><th>BĐH chấm</th><th>Người chốt</th></tr></thead>
              <tbody>
                {props.depts.filter((d) => !aud.departmentIds?.length || aud.departmentIds.includes(d.id)).map((d) => {
                  const a = asg.find((x) => x.departmentId === d.id) ?? { departmentId: d.id, evaluatorId: "", finalizerId: "" };
                  const up = (patch: Partial<Asg>) => setAsg([...asg.filter((x) => x.departmentId !== d.id), { ...a, ...patch }]);
                  return (
                    <tr key={d.id}>
                      <td>{d.label}<div className="text-xs text-slate-500">{d.group}</div></td>
                      <td>{draft ? <UserPicker value={a.evaluatorId || null} label={lab(a.evaluatorId)} onChange={(id, l) => { remember(id, l); up({ evaluatorId: id ?? "" }); }} /> : lab(a.evaluatorId) ?? "—"}</td>
                      <td>{draft ? <UserPicker value={a.finalizerId || null} label={lab(a.finalizerId)} onChange={(id, l) => { remember(id, l); up({ finalizerId: id ?? "" }); }} /> : lab(a.finalizerId) ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {draft && <button className="btn btn-primary" disabled={busy} onClick={saveAsg}>Lưu phân công</button>}
        </section>
      )}

      <section className="card space-y-3">
        <h2>4. Kiểm tra & vận hành đợt</h2>
        <div className="flex flex-wrap gap-2">
          {draft && <button className="btn" disabled={busy} onClick={validate}>Kiểm tra tuyến & cấu hình</button>}
          {draft && <button className="btn btn-primary" disabled={busy} onClick={() => action("open", "Mở đợt? Hệ thống sẽ khóa bộ tiêu chí và chụp lại đơn vị, nơi làm, chức danh, tuyến của từng hồ sơ.")}>Mở đợt</button>}
          {p.status === "OPEN" && <button className="btn" disabled={busy} onClick={() => action("close", "Đóng nộp hồ sơ? CBNV không còn gửi được; các cấp vẫn duyệt/chốt tiếp.")}>Đóng nộp hồ sơ</button>}
          {p.status === "CLOSED" && <button className="btn btn-primary" disabled={busy} onClick={() => action("publish", "Công bố kết quả? Yêu cầu mọi hồ sơ đã chốt.")}>Công bố kết quả</button>}
        </div>
        {issues && (
          <div className="space-y-1">
            <div className={issues.ok ? "ok" : "err"}>{issues.employeeCount} CBNV thuộc đối tượng · {issues.issues.filter((x) => x.severity === "error").length} lỗi · {issues.issues.filter((x) => x.severity === "warning").length} cảnh báo {issues.ok && "— có thể mở đợt"}</div>
            <ul className="max-h-80 overflow-auto text-sm">
              {issues.issues.slice(0, 300).map((x, i) => <li key={i} className={x.severity === "error" ? "text-red-700" : "text-amber-700"}>{x.severity === "error" ? "✖" : "⚠"} {x.ref && <b>{x.ref}: </b>}{x.message}</li>)}
            </ul>
          </div>
        )}
      </section>

      {(p.status === "OPEN" || p.status === "CLOSED") && <Reassign periodId={p.id} />}
    </div>
  );
}

function Reassign({ periodId }: { periodId: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [ev, setEv] = useState<{ id: string; label: string; status: string; steps: { level: number; isFinal: boolean; status: string; approver: string }[] } | null>(null);
  const [level, setLevel] = useState<number | null>(null);
  const [to, setTo] = useState<{ id: string; label: string } | null>(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<Error | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  return (
    <section className="card space-y-2">
      <h2>5. Chuyển người duyệt giữa đợt</h2>
      <p className="muted">Chỉ chuyển được bước chưa thực hiện. Lịch sử và lý do được ghi nhật ký.</p>
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); setErr(null); setOk(null); try { setEv(await api(`/api/admin/periods/${periodId}/evaluation?code=${encodeURIComponent(code)}`)); setLevel(null); } catch (e) { setErr(e as Error); setEv(null); } }}>
        <input className="input max-w-60" placeholder="ID đăng nhập hoặc mã phòng ban" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">Tra cứu</button>
      </form>
      <ErrorBox error={err} />
      {ok && <div className="ok">{ok}</div>}
      {ev && (
        <div className="space-y-2 text-sm">
          <div><b>{ev.label}</b> · {EVAL_STATUS[ev.status as keyof typeof EVAL_STATUS]?.label}</div>
          {ev.steps.map((s) => (
            <label key={s.level} className="flex items-center gap-2">
              <input type="radio" name="lv" disabled={s.status === "APPROVED"} checked={level === s.level} onChange={() => setLevel(s.level)} />
              {s.level === 0 ? "BĐH chấm" : s.isFinal ? "Chốt" : `Cấp ${s.level}`}: {s.approver} <span className="text-xs text-slate-500">({s.status})</span>
            </label>
          ))}
          {level !== null && (
            <div className="grid gap-2 sm:grid-cols-3">
              <UserPicker value={to?.id ?? null} label={to?.label} onChange={(id, l) => setTo(id ? { id, label: l! } : null)} placeholder="Người duyệt mới" />
              <input className="input" placeholder="Lý do (bắt buộc)" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn btn-primary" disabled={!to || !reason.trim()} onClick={async () => {
                setErr(null);
                try { await api(`/api/admin/evaluations/${ev.id}/reassign`, { body: { level, approverId: to!.id, reason } }); setOk("Đã chuyển người duyệt"); setEv(null); setTo(null); setReason(""); router.refresh(); } catch (e) { setErr(e as Error); }
              }}>Chuyển</button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
