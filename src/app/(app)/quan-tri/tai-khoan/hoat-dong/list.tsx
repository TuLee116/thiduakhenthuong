"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ActivityRow } from "@/server/services/activity";
import { api } from "@/components/client";
import { uiAlert, uiPrompt } from "@/components/dialog";
import { fmtDateTime } from "@/lib/labels";

type Tab = "online" | "open" | "on" | "off" | "all";
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
const active = (r: ActivityRow) => r.status !== "NOT_ISSUED";
const IN: Record<Tab, (r: ActivityRow) => boolean> = { online: (r) => r.live === "ONLINE", open: (r) => r.live !== "OFF", on: active, off: (r) => !active(r), all: () => true };
const LIVE = { ONLINE: ["Đang online", "bg-emerald-100 text-emerald-800"], OPEN: ["Còn đăng nhập", "bg-sky-100 text-sky-800"], OFF: ["Không đăng nhập", "bg-slate-100 text-slate-600"] } as const;
const ago = (iso: string | null, now: number) => {
  if (!iso) return "Chưa đăng nhập";
  const m = Math.max(0, Math.round((now - +new Date(iso)) / 60_000));
  return m < 1 ? "vừa xong" : m < 60 ? `${m} phút trước` : m < 1440 ? `${Math.floor(m / 60)} giờ trước` : fmtDateTime(iso);
};

export function ActivityList({ rows, now }: { rows: ActivityRow[]; now: string }) {
  const router = useRouter();
  const [tab, setTab] = useState<Tab>("on");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 20_000); return () => clearInterval(t); }, [router]);
  const at = +new Date(now);
  const n = (t: Tab) => rows.filter(IN[t]).length;
  const shown = useMemo(() => { const k = fold(q.trim()); return rows.filter((r) => IN[tab](r) && (!k || fold(`${r.name} ${r.title} ${r.loginId ?? ""}`).includes(k))).sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || a.name.localeCompare(b.name, "vi")); }, [rows, tab, q]);
  const can = shown.filter((r) => !r.self);
  const sel = can.filter((r) => pick.has(r.id));
  const run = async (action: "logout" | "reset", rs: ActivityRow[]) => {
    const names = rs.slice(0, 10).map((r) => r.name).join(", ") + (rs.length > 10 ? ` và ${rs.length - 10} người nữa` : "");
    const reason = await uiPrompt(action === "reset"
      ? `Reset ${rs.length} tài khoản về “Chưa kích hoạt”: ${names}?\n\nXoá mật khẩu và đăng xuất ngay. Lần sau người đó chỉ nhập ID rồi tự đặt mật khẩu mới. Điểm, phiếu, bình chọn đã làm KHÔNG bị xoá.\n\nLý do:`
      : `Đăng xuất ${rs.length} tài khoản: ${names}?\n\nMật khẩu giữ nguyên. Số liệu đang nhập mà chưa lưu có thể mất.\n\nLý do:`,
      action === "reset" ? "Dọn tài khoản sau khi test" : "Đăng xuất từ xa", { danger: true, ok: action === "reset" ? `Reset ${rs.length} tài khoản` : `Đăng xuất ${rs.length} tài khoản` });
    if (!reason?.trim()) return;
    setBusy(true); setMsg("");
    try {
      const r = await api<{ done: number; skipped: { name: string; why: string }[] }>("/api/admin/accounts/hoat-dong", { body: { action, ids: rs.map((x) => x.id), reason } });
      setPick(new Set()); setMsg(`${action === "reset" ? "Đã reset" : "Đã đăng xuất"} ${r.done} tài khoản${r.skipped.length ? ` · bỏ qua ${r.skipped.length}: ${r.skipped.slice(0, 5).map((x) => `${x.name} (${x.why})`).join("; ")}` : ""}`);
    } catch (e) { await uiAlert((e as Error).message); } finally { setBusy(false); router.refresh(); }
  };
  const TABS: [Tab, string][] = [["online", "Đang online"], ["open", "Còn đăng nhập"], ["on", "Đã kích hoạt"], ["off", "Chưa kích hoạt"], ["all", "Tất cả"]];
  return (
    <>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {TABS.map(([k, l]) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => { setTab(k); setPick(new Set()); }} className={`card !p-3 text-left ${tab === k ? "ring-2 ring-blue-600" : ""}`}>
            <span className="flex items-center gap-2 text-sm text-[var(--shell-muted)]">{k === "online" && <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden />}{l}</span><b className="text-2xl tabular-nums">{n(k)}</b>
          </button>
        ))}
      </div>
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <input className="input max-w-72" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm tên, chức vụ, ID…" aria-label="Tìm" />
          <button type="button" className="btn" onClick={() => router.refresh()}>↻ Kiểm tra lại</button>
          <span className="text-xs text-[var(--shell-muted)]">Lúc {fmtDateTime(now)} · tự làm mới mỗi 20 giây</span>
          <span className="ml-auto flex gap-2">
            <button type="button" className="btn" disabled={busy || !sel.length} onClick={() => run("logout", sel)}>Đăng xuất{sel.length ? ` (${sel.length})` : ""}</button>
            <button type="button" className="btn btn-danger" disabled={busy || !sel.length} onClick={() => run("reset", sel)}>{busy ? "Đang xử lý…" : `Reset kích hoạt${sel.length ? ` (${sel.length})` : ""}`}</button>
          </span>
        </div>
        {msg && <p role="status" className="text-sm font-semibold text-emerald-700">✓ {msg}</p>}
        <div className="tbl-wrap max-h-[65vh] overflow-auto"><table className="tbl text-sm" style={{ minWidth: "62rem" }}>
          <thead><tr><th className="w-10 text-center"><input type="checkbox" checked={can.length > 0 && sel.length === can.length} onChange={(e) => setPick(e.target.checked ? new Set(can.map((r) => r.id)) : new Set())} aria-label="Chọn tất cả dòng đang hiện" /></th><th>Họ tên</th><th>ID đăng nhập</th><th>Hoạt động</th><th>Kích hoạt</th><th>Dùng gần nhất</th><th className="w-28 text-center">Thao tác</th></tr></thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} className={pick.has(r.id) ? "bg-blue-50" : ""}>
                <td className="text-center"><input type="checkbox" disabled={r.self} checked={pick.has(r.id)} onChange={(e) => setPick((p) => { const s = new Set(p); if (e.target.checked) s.add(r.id); else s.delete(r.id); return s; })} aria-label={`Chọn ${r.name}`} /></td>
                <td><b>{r.name}</b>{r.self && <span className="badge ml-1 bg-slate-100 text-slate-700">Bạn</span>}{r.locked && <span className="badge ml-1 bg-red-100 text-red-700">Khoá</span>}<div className="text-xs text-[var(--shell-muted)]">{r.title}</div></td>
                <td className="font-mono text-xs">{r.loginId ?? <span className="font-sans text-amber-700">Chưa có email</span>}</td>
                <td><span className={`badge ${LIVE[r.live][1]}`}>{r.live === "ONLINE" && "● "}{LIVE[r.live][0]}</span>{r.sessions > 1 && <div className="text-xs text-[var(--shell-muted)]">{r.sessions} thiết bị / trình duyệt</div>}</td>
                <td><span className={`badge ${active(r) ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{r.status === "CHANGED" ? "Đã kích hoạt" : r.status === "NOT_ISSUED" ? "Chưa kích hoạt" : "Đang dùng mã tạm"}</span>{r.voted && <div className="text-xs font-semibold text-amber-700">Đã gửi phiếu bình chọn</div>}</td>
                <td className="text-xs">{ago(r.lastAt, at)}{r.device && <div className="text-[var(--shell-muted)]">{r.device}</div>}</td>
                <td className="text-center">{r.self || r.admin ? <span className="text-xs text-[var(--shell-muted)]">{r.self ? "—" : "Quản trị"}</span> : active(r) ? <button type="button" className="btn btn-sm" disabled={busy} onClick={() => run("reset", [r])}>Reset</button> : r.live !== "OFF" ? <button type="button" className="btn btn-sm" disabled={busy} onClick={() => run("logout", [r])}>Đăng xuất</button> : "—"}</td>
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={7} className="py-4 text-center text-[var(--shell-muted)]">Không có tài khoản nào.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>
  );
}
