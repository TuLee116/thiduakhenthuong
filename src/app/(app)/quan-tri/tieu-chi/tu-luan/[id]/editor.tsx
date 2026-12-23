"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, ApiError, ErrorBox } from "@/components/client";
import { ESSAY_KIND, type EssayConfig } from "@/server/kpi/essay";

type Kind = "INDIVIDUAL" | "UNIT";
type Q = EssayConfig["sections"][number]["questions"][number];
const TYPE: Record<Q["type"], string> = { TEXT: "Tự luận", SCORE: "Đánh giá theo điểm", TEXT_SCORE: "Tự luận + điểm" };
const blank = (kind: Kind): EssayConfig => ({
  sections: kind === "UNIT"
    ? [{ title: "Kết quả thực hiện nhiệm vụ của phòng ban", questions: [{ id: "1.1", text: "Kết quả thực hiện kế hoạch, nhiệm vụ được giao trong kỳ", type: "TEXT_SCORE", max: 40 }, { id: "1.2", text: "Phối hợp với các phòng ban / công trường", type: "TEXT_SCORE", max: 20 }] },
       { title: "Tồn tại & đề xuất", questions: [{ id: "2.1", text: "Tồn tại, hạn chế và nguyên nhân", type: "TEXT" }, { id: "2.2", text: "Đề xuất khen thưởng / kiến nghị", type: "TEXT" }] }]
    : [{ title: "Kết quả công việc", questions: [{ id: "1.1", text: "Kết quả thực hiện công việc được giao", type: "TEXT_SCORE", max: 40 }, { id: "1.2", text: "Chất lượng, tiến độ công việc", type: "TEXT_SCORE", max: 30 }] },
       { title: "Ý thức – thái độ", questions: [{ id: "2.1", text: "Chấp hành nội quy, phối hợp đồng nghiệp", type: "TEXT_SCORE", max: 30 }, { id: "2.2", text: "Thành tích nổi bật / lý do đề xuất", type: "TEXT" }] }],
  grading: [{ label: "Xuất sắc", min: 95 }, { label: "Tốt", min: 85 }, { label: "Đạt", min: 75 }],
  fallback: "Cần cải thiện",
});

/** Soạn mẫu tự luận: mục → câu hỏi (tự luận / đánh giá theo điểm / cả hai), ngưỡng xếp loại theo % điểm */
export default function EssayEditor({ id, locked, init, kind }: { id: string | null; locked: boolean; init: { code: string; name: string; kind: Kind; config: EssayConfig } | null; kind: Kind }) {
  const router = useRouter();
  const [code, setCode] = useState(init?.code ?? "");
  const [name, setName] = useState(init?.name ?? "");
  const [k, setK] = useState<Kind>(init?.kind ?? kind);
  const [cfg, setCfg] = useState<EssayConfig>(init?.config ?? blank(kind));
  const [err, setErr] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const ro = locked;
  const total = cfg.sections.flatMap((s) => s.questions).reduce((t, q) => t + (q.type === "TEXT" ? 0 : q.max ?? 0), 0);
  const setSec = (i: number, patch: Partial<EssayConfig["sections"][number]>) => setCfg({ ...cfg, sections: cfg.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const setQ = (i: number, qi: number, patch: Partial<Q>) => setSec(i, { questions: cfg.sections[i].questions.map((q, j) => (j === qi ? { ...q, ...patch } : q)) });
  const renumber = (c: EssayConfig): EssayConfig => ({ ...c, sections: c.sections.map((s, i) => ({ ...s, questions: s.questions.map((q, j) => ({ ...q, id: `${i + 1}.${j + 1}`, ...(q.type === "TEXT" ? { max: undefined } : {}) })) })) });

  async function save() {
    setBusy(true); setErr(null);
    try {
      const r = await api<{ id: string }>(`/api/admin/criteria/essay${id ? `?id=${id}` : ""}`, { body: { code, name, kind: k, config: renumber(cfg) } });
      router.push(`/quan-tri/tieu-chi/tu-luan/${r.id}`); router.refresh();
    } catch (e) { setErr(e as ApiError); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <Link href="/quan-tri/tieu-chi" className="text-sm">← Hệ quy chiếu</Link>
      <h1>{id ? "Mẫu phiếu tự luận" : "Tạo mẫu phiếu tự luận"}</h1>
      {locked && <div className="warn text-sm">Mẫu đã dùng ở đợt đã mở — chỉ xem. Muốn sửa: <Link href={`/quan-tri/tieu-chi/tu-luan/moi?from=${id}`}>tạo bản sao</Link>.</div>}
      <section className="card grid gap-3 sm:grid-cols-4">
        <label><span className="label">Mã mẫu *</span><input className="input uppercase" disabled={ro} value={code} onChange={(e) => setCode(e.target.value)} placeholder="vd: TL-CN-2026" /></label>
        <label className="sm:col-span-2"><span className="label">Tên mẫu *</span><input className="input" disabled={ro} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label><span className="label">Loại</span><select className="input" disabled={ro} value={k} onChange={(e) => setK(e.target.value as Kind)}>{Object.entries(ESSAY_KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
      </section>
      {cfg.sections.map((s, i) => (
        <section key={i} className="card space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <b>{i + 1}.</b><input className="input flex-1" disabled={ro} value={s.title} onChange={(e) => setSec(i, { title: e.target.value })} placeholder="Tên mục" />
            {!ro && cfg.sections.length > 1 && <button className="btn btn-sm text-red-700" onClick={() => setCfg({ ...cfg, sections: cfg.sections.filter((_, j) => j !== i) })}>Xoá mục</button>}
          </div>
          {s.questions.map((q, qi) => (
            <div key={qi} className="grid gap-2 rounded-lg border border-[var(--shell-line)] p-2 sm:grid-cols-[3rem_1fr_9rem_6rem_auto]">
              <span className="pt-2 text-sm font-semibold">{i + 1}.{qi + 1}</span>
              <div className="space-y-1">
                <input className="input" disabled={ro} value={q.text} onChange={(e) => setQ(i, qi, { text: e.target.value })} placeholder="Nội dung câu hỏi / tiêu chí" />
                <input className="input text-xs" disabled={ro} value={q.hint ?? ""} onChange={(e) => setQ(i, qi, { hint: e.target.value || undefined })} placeholder="Gợi ý cách điền (không bắt buộc)" />
              </div>
              <select className="input" disabled={ro} value={q.type} onChange={(e) => setQ(i, qi, { type: e.target.value as Q["type"], ...(e.target.value !== "TEXT" && !q.max ? { max: 10 } : {}) })}>{Object.entries(TYPE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              {q.type !== "TEXT" ? <input className="input" disabled={ro} type="number" min={1} value={q.max ?? ""} onChange={(e) => setQ(i, qi, { max: Number(e.target.value) || undefined })} title="Điểm tối đa" /> : <span />}
              {!ro && s.questions.length > 1 ? <button className="btn btn-sm text-red-700" onClick={() => setSec(i, { questions: s.questions.filter((_, j) => j !== qi) })}>✕</button> : <span />}
            </div>
          ))}
          {!ro && <button className="btn btn-sm" onClick={() => setSec(i, { questions: [...s.questions, { id: `${i + 1}.${s.questions.length + 1}`, text: "", type: "TEXT" }] })}>+ Thêm câu</button>}
        </section>
      ))}
      {!ro && <button className="btn" onClick={() => setCfg({ ...cfg, sections: [...cfg.sections, { title: "", questions: [{ id: `${cfg.sections.length + 1}.1`, text: "", type: "TEXT" }] }] })}>+ Thêm mục</button>}
      <section className="card space-y-2 text-sm">
        <h2 className="!mb-0">Xếp loại theo % điểm <span className="font-normal text-slate-500">· tổng điểm tối đa {total}</span></h2>
        {cfg.grading.map((g, i) => (
          <div key={i} className="flex items-center gap-2">
            <input className="input max-w-56" disabled={ro} value={g.label} onChange={(e) => setCfg({ ...cfg, grading: cfg.grading.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} />
            <span>từ</span><input className="input !w-24" disabled={ro} type="number" min={0} max={100} value={g.min} onChange={(e) => setCfg({ ...cfg, grading: cfg.grading.map((x, j) => (j === i ? { ...x, min: Number(e.target.value) } : x)) })} /><span>% trở lên</span>
            {!ro && <button className="btn btn-sm text-red-700" onClick={() => setCfg({ ...cfg, grading: cfg.grading.filter((_, j) => j !== i) })}>✕</button>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          {!ro && <button className="btn btn-sm" onClick={() => setCfg({ ...cfg, grading: [...cfg.grading, { label: "", min: 0 }] })}>+ Thêm mức</button>}
          <span>Dưới các mức:</span><input className="input max-w-56" disabled={ro} value={cfg.fallback} onChange={(e) => setCfg({ ...cfg, fallback: e.target.value })} />
        </div>
        <p className="text-xs text-slate-500">Mẫu không có câu đánh giá theo điểm thì chỉ lưu nội dung tự luận, không xếp loại theo điểm.</p>
      </section>
      <ErrorBox error={err} />
      {!ro && <div className="shell-actionbar sticky bottom-3 z-20 flex justify-end"><button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Đang lưu…" : "Lưu mẫu"}</button></div>}
    </div>
  );
}
