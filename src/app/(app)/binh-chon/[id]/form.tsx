"use client";
import { uiConfirm } from "@/components/dialog";
import { useLocalDraft } from "@/components/local-draft";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { fmtDateTime } from "@/lib/labels";

type Target = { targetType: "DEPARTMENT" | "BLOCK"; targetId: string; code: string; name: string; group: string | null; own: boolean };
type Data = {
  campaign: { id: string; name: string; period: string; status: "OPEN" | "CLOSED"; rules: string | null; mode: "SCORE" | "GRADE"; scoreMin: string; scoreMax: string; decimals: number; requireAll: boolean; minTargets: number; excludeOwnUnit: boolean };
  targets: Target[];
  ballot: { submittedAt: string; entries: { targetType: string; targetId: string; score: string; comment: string | null }[] } | null;
};

const key = (t: { targetType: string; targetId: string }) => `${t.targetType}:${t.targetId}`;

const GRADE_LABEL: Record<number, string> = { 2: "Xuất sắc", 1: "Tốt", 0: "—" };

export default function BallotForm({ data }: { data: Data }) {
  const router = useRouter();
  const c = data.campaign;
  const submitted = data.ballot;
  const init = Object.fromEntries((submitted?.entries ?? []).map((e) => [key(e), { score: e.score, comment: e.comment ?? "" }]));
  const [vals, setVals] = useState<Record<string, { score: string; comment: string }>>(init);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const readOnly = !!submitted || c.status !== "OPEN";
  const initJson = JSON.stringify(init);
  const local = useLocalDraft(readOnly ? null : `binh-chon:${c.id}`, vals, JSON.stringify(vals) !== initJson, null, (v) => setVals(v));
  const grade = c.mode === "GRADE";
  const min = Number(c.scoreMin);
  const max = Number(c.scoreMax);
  const step = c.decimals ? 1 / 10 ** c.decimals : 1;

  const groups = useMemo(() => {
    const blocks = data.targets.filter((t) => t.targetType === "BLOCK");
    const depts = data.targets.filter((t) => t.targetType === "DEPARTMENT");
    const byBlock = new Map<string, Target[]>();
    depts.forEach((d) => byBlock.set(d.group ?? "", [...(byBlock.get(d.group ?? "") ?? []), d]));
    return { blocks, byBlock: [...byBlock.entries()] };
  }, [data.targets]);

  const filled = data.targets.filter((t) => (vals[key(t)]?.score ?? "").trim() !== "");
  const bad = filled.filter((t) => {
    const n = Number(vals[key(t)].score.replace(",", "."));
    return !Number.isFinite(n) || n < min || n > max;
  });
  // Xếp loại: đúng 1 Xuất sắc + 1 Tốt (khác đơn vị); đơn vị còn lại không đánh giá
  const pickOf = (lv: string) => data.targets.find((t) => vals[key(t)]?.score === lv);
  const xsPick = grade ? pickOf("2") : undefined, totPick = grade ? pickOf("1") : undefined;
  const enough = grade ? !!xsPick && !!totPick : c.requireAll ? filled.length === data.targets.length : filled.length >= c.minTargets;
  /** Chọn mức cho 1 đơn vị: mỗi mức chỉ 1 đơn vị — chọn đơn vị khác thì bỏ chọn đơn vị cũ */
  const pick = (t: Target, lv: "2" | "1") => setVals((s) => {
    const n: typeof s = {};
    for (const [k, v] of Object.entries(s)) n[k] = v.score === lv ? { ...v, score: "" } : v;
    const cur = n[key(t)] ?? { score: "", comment: "" };
    n[key(t)] = { ...cur, score: cur.score === lv ? "" : lv };
    return n;
  });

  async function send() {
    if (!await uiConfirm("Phiếu bình chọn chỉ gửi MỘT LẦN và không sửa được. Xác nhận gửi?")) return;
    setBusy(true); setErr(null);
    try {
      await api(`/api/votes/${c.id}/ballot`, {
        body: { entries: filled.filter((t) => !grade || ["1", "2"].includes(vals[key(t)].score)).map((t) => ({ targetType: t.targetType, targetId: t.targetId, score: vals[key(t)].score.replace(",", "."), comment: vals[key(t)].comment || null })) },
      });
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const row = (t: Target) => {
    const v = vals[key(t)] ?? { score: "", comment: "" };
    const set = (p: Partial<typeof v>) => setVals((s) => ({ ...s, [key(t)]: { ...v, ...p } }));
    const n = Number(v.score.replace(",", "."));
    const invalid = v.score.trim() !== "" && (!Number.isFinite(n) || n < min || n > max);
    return (
      <tr key={key(t)}>
        <td>{t.name}{t.own && <span className="ml-1 badge bg-slate-100 text-slate-600">Đơn vị của bạn</span>}<div className="font-mono text-xs text-slate-400">{t.code}</div></td>
        <td className={grade ? "w-72" : "w-32"}>
          {grade ? (
            readOnly ? <span className="font-semibold">{GRADE_LABEL[Number(v.score)] ?? "—"}</span> : (
              <div className="flex flex-wrap gap-1" role="group" aria-label={`Xếp loại ${t.name}`}>
                {([["2", "Xuất sắc"], ["1", "Tốt"]] as const).map(([val, lbl]) => (
                  <button key={val} type="button" aria-pressed={v.score === val} className={`btn btn-sm ${v.score === val ? (val === "2" ? "btn-primary" : "btn-primary !bg-sky-600") : ""}`} onClick={() => pick(t, val)}>{lbl}</button>
                ))}
              </div>
            )
          ) : readOnly ? <span className="font-semibold">{v.score || "—"}</span> : (
            <input className={`input text-right ${invalid ? "border-red-500" : ""}`} inputMode="decimal" type="number" min={min} max={max} step={step} value={v.score} onChange={(e) => set({ score: e.target.value })} aria-label={`Điểm ${t.name}`} />
          )}
        </td>
        <td className="hidden md:table-cell">
          {readOnly ? <span className="text-xs text-slate-600">{v.comment}</span> : (
            <input className="input" maxLength={1000} value={v.comment} placeholder="Ghi chú (không bắt buộc)" onChange={(e) => set({ comment: e.target.value })} />
          )}
        </td>
      </tr>
    );
  };
  const table = (rows: Target[]) => (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead><tr><th>Đơn vị</th><th className={grade ? "w-72" : "w-32"}>{grade ? "Xếp loại" : `Điểm (${c.scoreMin}–${c.scoreMax})`}</th><th className="hidden md:table-cell">Ghi chú</th></tr></thead>
        <tbody>{rows.map(row)}</tbody>
      </table>
    </div>
  );

  return (
    <>
      {local.banner}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1>{c.name}</h1>
          <p className="muted">{c.period}</p>
        </div>
        <Link href="/binh-chon" className="btn btn-sm">← Bình chọn</Link>
      </div>
      {submitted ? (
        <div className="ok">Bạn đã gửi phiếu bình chọn lúc {fmtDateTime(submitted.submittedAt)}. Phiếu đã khóa, không sửa được. Kết quả xếp hạng công bố sau khi đóng bình chọn.</div>
      ) : c.status !== "OPEN" ? (
        <div className="warn">Bình chọn đã đóng.</div>
      ) : null}
      <section className="card space-y-1 text-sm">
        <h2>Thể lệ</h2>
        {c.rules ? <div className="whitespace-pre-line">{c.rules}</div> : <p className="muted">Chưa có thể lệ chi tiết.</p>}
        <ul className="list-disc pl-5 text-slate-600">
          <li>{grade ? <>Chọn <b>1 đơn vị Xuất sắc</b> và <b>1 đơn vị Tốt</b> (khác nhau); các đơn vị còn lại không đánh giá.</> : <>Thang điểm: {c.scoreMin} – {c.scoreMax}{c.decimals ? `, tối đa ${c.decimals} chữ số thập phân` : ", số nguyên"}.</>}</li>
          {!grade && <li>{c.requireAll ? "Chấm đủ tất cả đơn vị trong danh sách." : `Chấm tối thiểu ${c.minTargets} đơn vị.`}</li>}
          {c.excludeOwnUnit && <li>Không chấm phòng/ban, khối của chính mình.</li>}
          <li>Mỗi người bình chọn một lần; phiếu không sửa được sau khi gửi.</li>
          {grade && <li>Ban Lãnh đạo và quản trị hệ thống xem được lựa chọn của từng người; người khác chỉ thấy tổng số phiếu.</li>}
        </ul>
      </section>
      {groups.blocks.length > 0 && (
        <section className="space-y-2">
          <h2>Khối</h2>
          {table(groups.blocks)}
        </section>
      )}
      {groups.byBlock.length > 0 && (
        <section className="space-y-3">
          <h2>Phòng/ban</h2>
          {groups.byBlock.map(([g, rows]) => (
            <div key={g} className="space-y-1">
              <h3 className="text-sm">{g || "Khác"}</h3>
              {table(rows)}
            </div>
          ))}
        </section>
      )}
      {!readOnly && (
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center gap-3 border-t border-slate-200 bg-white/95 py-3">
          {grade
            ? <span className="text-sm">Xuất sắc: <b className={xsPick ? "text-emerald-700" : "text-red-600"}>{xsPick?.name ?? "chưa chọn"}</b> · Tốt: <b className={totPick ? "text-sky-700" : "text-red-600"}>{totPick?.name ?? "chưa chọn"}</b></span>
            : <span className="text-sm">Đã chấm <b>{filled.length}</b>/{data.targets.length} đơn vị{bad.length > 0 && <span className="text-red-600"> · {bad.length} điểm ngoài thang</span>}</span>}
          <button className="btn btn-primary ml-auto" disabled={busy || !enough || bad.length > 0} onClick={send}>{busy ? "Đang gửi…" : "Gửi phiếu bình chọn"}</button>
          {local.status}
          <div className="w-full"><ErrorBox error={err} /></div>
        </div>
      )}
    </>
  );
}
