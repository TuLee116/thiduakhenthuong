"use client";
import { uiConfirm } from "@/components/dialog";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import type { AssignPreview } from "@/server/services/assignments";
import { Fact, FilePick, Panel, Stats, Status, Step, Steps } from "@/components/import-kit";

export function AssignUpload() {
  const router = useRouter();
  const [p, setP] = useState<AssignPreview | null>(null);
  const [done, setDone] = useState<{ pairs: number; sheetsUpdated: number } | null>(null);
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  /** Nguồn của bản xem trước đang hiện: tên file hoặc ghi chú NĐG */
  const [src, setSrc] = useState<{ kind: "file" | "notes"; name: string } | null>(null);

  async function preview(f: File) {
    setSrc({ kind: "file", name: f.name });
    setErr(null); setP(null); setDone(null); setBusy(true);
    const form = new FormData();
    form.append("file", f);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/preview", { form })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function fromNotes() {
    setSrc({ kind: "notes", name: "Ghi chú NĐG của danh sách ①" });
    setErr(null); setP(null); setDone(null); setBusy(true);
    try { setP(await api<AssignPreview>("/api/admin/import/assign/from-notes", { body: {} })); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }
  async function commit() {
    if (!p) return;
    if (!await uiConfirm(`Ghi ${p.pairs} phân công cho ${p.subjects} CBNV (thay toàn bộ phân công cũ)?`)) return;
    setBusy(true); setErr(null);
    try { setDone(await api("/api/admin/import/assign/commit", { body: { batchId: p.batchId } })); setP(null); router.refresh(); } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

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
      {done && <Status tone="ok">✓ Đã ghi {done.pairs} phân công{done.sheetsUpdated ? ` · cập nhật ${done.sheetsUpdated} phiếu chưa chốt` : ""}</Status>}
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
              <thead><tr><th>Người chấm</th><th>ID đăng nhập</th><th className="text-right">Số CBNV</th><th className="text-right">Trong đó kiêm nhiệm</th><th /></tr></thead>
              <tbody>
                {p.evaluators.map((e) => (
                  <tr key={e.id}><td>{e.name}</td><td className="font-mono text-xs">{e.login}</td><td className="text-right">{e.count}</td><td className="text-right">{e.multi || ""}</td>
                    <td>{!e.canLogin && <span className="badge bg-amber-100 text-amber-800">chưa là tài khoản đánh giá</span>}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="btn btn-primary" disabled={busy || p.errors.length > 0} onClick={commit}>Ghi phân công</button>
        </div>
      )}
    </div>
  );
}
