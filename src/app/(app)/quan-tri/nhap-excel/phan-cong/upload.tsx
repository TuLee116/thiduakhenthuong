"use client";
import { uiConfirm, uiPrompt } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { AssignPreview } from "@/server/services/assignments";
import { Fact, FilePick, Panel, Stats, Status, Step, Steps } from "@/components/import-kit";

export function AssignUpload() {
  const router = useRouter();
  const [p, setP] = useState<AssignPreview | null>(null);
  const [done, setDone] = useState<{ pairs: number; sheetsUpdated: number; locked?: number; emailed?: number } | null>(null);
  const [lockAbsent, setLockAbsent] = useState(false);
  const [sel, setSel] = useState<string[]>([]); // người vắng mặt được tích để xoá
  const [delMsg, setDelMsg] = useState<string | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** Nguồn của bản xem trước đang hiện: tên file hoặc ghi chú NĐG */
  const [src, setSrc] = useState<{ kind: "file" | "notes"; name: string } | null>(null);

  async function preview(f: File) {
    setSrc({ kind: "file", name: f.name });
    setErr(null); setP(null); setDone(null); setSel([]); setDelMsg(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function fromNotes() {
    setSrc({ kind: "notes", name: "Ghi chú NĐG của danh sách ①" });
    setErr(null); setP(null); setDone(null); setSel([]); setDelMsg(null); setBusy(true);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/from-notes", { body: {} })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  /** Xoá hẳn những người đã tích (dùng chung chức năng “Xoá sạch” của Quản trị → Tài khoản) — thực hiện ngay, không chờ bấm Ghi */
  async function removeAbsent() {
    const list = (p?.absent ?? []).filter((x) => sel.includes(x.id));
    if (!p || !list.length) return;
    const names = list.slice(0, 10).map((x) => x.name).join(", ") + (list.length > 10 ? `… (+${list.length - 10})` : "");
    const reason = await uiPrompt(`XOÁ ${list.length} người khỏi hệ thống?\n\n${names}\n\nXoá ngay tài khoản và hồ sơ, điểm, KPI, bình chọn của từng người, KHÔNG khôi phục được trên hệ thống. Chỉ muốn tạm ngưng thì dùng ô Khoá.\n\nLý do:`, "Đã nghỉ việc");
    if (!reason?.trim()) return;
    setBusy(true); setErr(null); setDelMsg(null);
    try {
      const r = await api<{ done: number; skipped: { fullName: string; why: string }[] }>("/api/admin/accounts/bulk", { body: { action: "delete", ids: list.map((x) => x.id), reason: reason.trim() } });
      const kept = new Set(r.skipped.map((x) => x.fullName));
      const gone = new Set(list.filter((x) => !kept.has(x.name)).map((x) => x.id));
      setP({ ...p, absent: (p.absent ?? []).filter((x) => !gone.has(x.id)) }); setSel([]);
      setDelMsg(`Đã xoá ${r.done} người khỏi hệ thống${r.skipped.length ? ` · bỏ qua ${r.skipped.map((x) => `${x.fullName} (${x.why})`).join(", ")}` : ""}`);
      router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p) return;
    const lock = lockAbsent && !!p.absent?.length;
    if (!await uiConfirm(`Ghi ${p.pairs} phân công cho ${p.subjects} CBNV (thay toàn bộ phân công cũ)${lock ? ` và KHOÁ ${p.absent!.length} CBNV không còn trong danh sách` : ""}?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api("/api/admin/import/assign/commit", { body: { batchId: p.batchId, lockAbsent: lock } })); setP(null); setLockAbsent(false); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  const sum = (f: (e: AssignPreview["evaluators"][number]) => number) => (p?.evaluators ?? []).reduce((t, e) => t + f(e), 0);

  return (
    <div className="space-y-3">
      <Panel title="Phân công chấm" lead="Ai chấm ai, lấy từ cột “Người đánh giá” của file danh sách CBNV. Ghi sẽ thay toàn bộ phân công cũ."
        help={<ul>
          <li><b>Kiêm nhiệm:</b> ô “Người đánh giá” ghi 2–3 người (mỗi người 1 dòng) → mỗi người chấm 1 phiếu riêng, điểm chung theo trọng số (sheet có cột “Phân bổ trọng số”).</li>
          <li><b>Không đánh giá:</b> ghi “Lãnh đạo” hoặc “Không xét”.</li>
          <li><b>Chưa đủ 6 tháng:</b> sheet tên có “chưa đủ 6 tháng” → vẫn phân công, chỉ được đề xuất danh hiệu dành cho “Chưa đủ 6 tháng / Tất cả”, không cần phiếu KPI.</li>
          <li>Khớp người theo <b>Họ và tên</b> như danh sách ở bước 1. Người chấm cần là <b>tài khoản đánh giá</b> đang hoạt động (<a href="/quan-tri/tai-khoan">Quản trị → Tài khoản</a>).</li>
          <li>Phiếu chưa chốt của đợt đang chạy được cập nhật người chấm / trọng số; phiếu đã chốt giữ nguyên.</li>
          <li><b>Không có file:</b> lấy từ ghi chú “NĐG: Người A, Người B” của danh sách CBNV — <button type="button" className="underline" disabled={busy} onClick={fromNotes}>lấy phân công từ ghi chú NĐG</button> (không có trọng số, không có thông tin 6 tháng).</li>
        </ul>}>
        <Steps>
          <Step n={1} title="Chọn file danh sách CBNV" hint="File có cột HỌ VÀ TÊN và NGƯỜI ĐÁNH GIÁ. Hệ thống chỉ xem trước — chưa ghi gì.">
            <FilePick onFile={preview} disabled={busy} name={src?.kind === "file" ? src.name : null} />
            {busy && <span className="muted">Đang đọc file…</span>}
          </Step>
          <Step n={2} title="Kiểm tra và ghi" hint="Đúng nguồn, không còn lỗi thì bấm Ghi phân công ở cuối." done={!!done} />
        </Steps>
      </Panel>
      <ErrorBox error={err} />
      {done && <Status tone="ok">✓ Đã ghi {done.pairs} phân công{done.sheetsUpdated ? ` · cập nhật ${done.sheetsUpdated} phiếu chưa chốt` : ""}{done.emailed ? ` · điền email cho ${done.emailed} người` : ""}{done.locked ? ` · đã khoá ${done.locked} CBNV không còn trong danh sách` : ""}</Status>}
      {p && (
        <div className="space-y-2">
          <Status tone={p.errors.length ? "bad" : "ok"}>{p.errors.length ? `✕ ${p.errors.length} lỗi — sửa file rồi chọn lại` : "✓ Không có lỗi — sẵn sàng ghi"}</Status>
          <Fact k="Nguồn dữ liệu" tone={src?.kind === "notes" ? "warn" : undefined}>{src?.kind === "notes" ? <>Ghi chú NĐG của danh sách CBNV — <b>không đọc file</b></> : <>File <b>{src?.name}</b></>}</Fact>
          <Stats items={[
            { l: "CBNV được phân công", v: p.subjects, sub: `${p.rows} dòng có người đánh giá` },
            { l: "Kiêm nhiệm", v: p.multi },
            { l: "Không đánh giá", v: p.skipped, sub: "Lãnh đạo / Không xét" },
            { l: "Phân công", v: p.pairs, sub: `+${p.diff.added} · −${p.diff.removed} · giữ ${p.diff.unchanged}`, tone: p.diff.added || p.diff.removed ? "info" : undefined },
            ...(p.tenure ? [{ l: "Đủ 6 tháng", v: p.tenure.full, tone: "ok" as const }, { l: "Chưa đủ 6 tháng", v: p.tenure.short, sub: p.tenure.changed ? `đổi ${p.tenure.changed} người` : undefined, tone: "warn" as const }] : []),
          ]} />
          <Fact k="Trọng số kiêm nhiệm">{p.weightSheet ? <>Sheet <b>{p.weightSheet}</b> · {p.weighted}/{p.multi} người dùng trọng số của file{p.diff.reweighted ? ` · đổi trọng số ${p.diff.reweighted}` : ""}</> : <>Không có trong {src?.kind === "notes" ? "ghi chú" : "file"} — hệ thống tự chia</>}</Fact>
          <Fact k="Thời gian làm việc" tone={!p.tenure ? "warn" : undefined}>{p.tenure ? <>Sheet “chưa đủ 6 tháng” · {p.tenure.short} người chỉ được đề xuất giải dành cho nhân sự mới / tất cả</> : <>Không có sheet “chưa đủ 6 tháng” — giữ nguyên hiện có</>}</Fact>
          <Fact k="Email (ID đăng nhập)" tone={!p.email || p.email.conflicts.length ? "warn" : undefined}>{p.email ? <>Sẽ điền cho <b>{p.email.fill}</b> người chưa có · {p.email.same} người đã đúng · {p.email.missing.length} người file cũng chưa có email{p.email.conflicts.length ? ` · ${p.email.conflicts.length} người cần xem lại` : ""}</> : <>Không có cột EMAIL trong {src?.kind === "notes" ? "ghi chú" : "file"}</>}</Fact>
          {p.email && p.email.conflicts.length > 0 && (
            <details className="card text-sm"><summary className="cursor-pointer"><b>Email cần xem lại ({p.email.conflicts.length})</b> <span className="text-[var(--shell-muted)]">— không điền, không chặn ghi</span></summary>
              <ul className="ml-5 mt-1 list-disc">{p.email.conflicts.map((x, i) => <li key={i}>{x}</li>)}</ul></details>
          )}
          {p.email && p.email.missing.length > 0 && (
            <details className="card text-sm"><summary className="cursor-pointer"><b>CBNV chưa có email ({p.email.missing.length})</b> <span className="text-[var(--shell-muted)]">— bổ sung vào cột EMAIL của file</span></summary>
              <p className="mt-1">{p.email.missing.join(" · ")}</p></details>
          )}
          {p.errors.length > 0 && (
            <div className="err text-sm"><b>Lỗi (phải sửa):</b>
              <ul className="ml-5 list-disc">{p.errors.map((x, i) => <li key={i}>{x.row ? `Dòng ${x.row}: ` : ""}{x.message}</li>)}</ul>
            </div>
          )}
          {p.warnings.length > 0 && (
            <details className="card text-sm" open={p.warnings.length <= 15}>
              <summary className="cursor-pointer"><b>Cảnh báo ({p.warnings.length})</b> <span className="text-[var(--shell-muted)]">— không chặn ghi</span></summary>
              <ul className="ml-5 mt-1 list-disc">{p.warnings.map((x, i) => <li key={i}>{x.row ? `Dòng ${x.row}: ` : ""}{x.message}</li>)}</ul>
            </details>
          )}
          <div className="tbl-wrap">
            <table className="tbl text-sm">
              <thead><tr><th>Người chấm</th><th>ID đăng nhập</th>{p.tenure && <><th className="text-right">Đủ 6 tháng</th><th className="text-right">Chưa đủ 6 tháng</th></>}<th className="text-right">Tổng CBNV</th><th className="text-right">Trong đó kiêm nhiệm</th><th /></tr></thead>
              <tbody>
                {p.evaluators.map((e) => (
                  <tr key={e.id}><td>{e.name}</td><td className="font-mono text-xs">{e.login}</td>{p.tenure && <><td className="text-right tabular-nums">{e.count - e.short}</td><td className="text-right tabular-nums">{e.short || "–"}</td></>}<td className="text-right font-semibold tabular-nums">{e.count}</td><td className="text-right tabular-nums">{e.multi || ""}</td>
                    <td>{!e.canLogin && <span className="badge bg-amber-100 text-amber-800">chưa là tài khoản đánh giá</span>}</td></tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold"><td colSpan={2}>Tổng lượt chấm</td>{p.tenure && <><td className="text-right tabular-nums">{sum((e) => e.count - e.short)}</td><td className="text-right tabular-nums">{sum((e) => e.short)}</td></>}<td className="text-right tabular-nums">{sum((e) => e.count)}</td><td className="text-right tabular-nums">{sum((e) => e.multi)}</td><td /></tr>
                <tr className="font-semibold"><td colSpan={2}>Số CBNV (mỗi người tính 1 lần)</td>{p.tenure && <><td className="text-right tabular-nums">{p.tenure.full}</td><td className="text-right tabular-nums">{p.tenure.short}</td></>}<td className="text-right tabular-nums">{p.subjects}</td><td className="text-right tabular-nums">{p.multi}</td><td /></tr>
              </tfoot>
            </table>
          </div>
          {delMsg && <Status tone="ok">✓ {delMsg}</Status>}
          {p.absent && p.absent.length > 0 && (
            <details className="warn text-sm" open={p.absent.length <= 20}>
              <summary className="cursor-pointer"><b>{p.absent.length} CBNV đang có trên hệ thống nhưng không có trong file</b> (cả danh sách đủ và chưa đủ 6 tháng) — có thể đã nghỉ việc</summary>
              <div className="tbl-wrap mt-2"><table className="tbl text-sm">
                <thead><tr><th className="w-8"><input type="checkbox" aria-label="Chọn tất cả để xoá" checked={sel.length === p.absent.length} onChange={(e) => setSel(e.target.checked ? p.absent!.map((x) => x.id) : [])} /></th><th className="w-10 text-right">#</th><th>Họ tên</th><th>Chức vụ</th><th>Đơn vị</th></tr></thead>
                <tbody>{p.absent.map((x, i) => <tr key={x.id}><td><input type="checkbox" aria-label={`Chọn ${x.name} để xoá`} checked={sel.includes(x.id)} onChange={(e) => setSel((v) => (e.target.checked ? [...v, x.id] : v.filter((y) => y !== x.id)))} /></td><td className="text-right tabular-nums">{i + 1}</td><td>{x.name}</td><td>{x.position}</td><td>{x.unit}</td></tr>)}</tbody>
              </table></div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <button type="button" className="btn btn-sm btn-danger" disabled={busy || !sel.length} onClick={removeAbsent}>🗑 Xoá khỏi hệ thống{sel.length ? ` (${sel.length} người)` : ""}</button>
                <span className="text-xs">{sel.length ? "Xoá ngay, không khôi phục được" : "Tích ô đầu dòng để chọn người cần xoá"}</span>
              </div>
              <label className="mt-2 flex items-center gap-2 font-semibold"><input type="checkbox" checked={lockAbsent} onChange={(e) => setLockAbsent(e.target.checked)} /> Khoá {p.absent.length} người này khi ghi (không còn được đánh giá, đề xuất, bình chọn; mở lại được ở Quản trị → Tài khoản)</label>
            </details>
          )}
          <button className="btn btn-primary" disabled={busy || p.errors.length > 0} onClick={commit}>Ghi phân công{lockAbsent && p.absent?.length ? ` · khoá ${p.absent.length} người` : ""}</button>
        </div>
      )}
    </div>
  );
}
