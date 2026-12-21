"use client";
import { HeroDialog } from "@/components/hero-dialog";
/** Bảng trọng số 4 nhóm tiêu chí theo chức danh (= điểm tối đa từng nhóm, cộng 100) — tô đậm dần theo trọng số */
type Table = { template: { code: string; name: string }; sections: { name: string; rows: { no: number; name: string; grade: string; w: [number, number, number, number]; total: number }[] }[] };
const lvl = (x: number) => (x >= 45 ? 5 : x >= 35 ? 4 : x >= 25 ? 3 : x >= 20 ? 2 : x >= 15 ? 1 : 0);

export function BchWeights({ data, card = false }: { data: Table; card?: boolean }) {
  return (
    <HeroDialog btnClass={card ? "aw-wt-btn" : undefined} label={card ? <><span className="aw-split-h"><span>Trọng số chức danh</span><b>Xem ↗</b></span><span className="aw-split-bar aw-wt-bar">{["An toàn", "Chất lượng", "Tiến độ", "Hiệu quả"].map((g) => <span key={g}>{g}</span>)}</span></> : "▦ Trọng số 4 nhóm tiêu chí"} eyebrow={`KPI cá nhân theo chức danh · mẫu ${data.template.name}`} title="Trọng số 4 nhóm tiêu chí = Điểm tối đa (cộng 100)">
      <span className="wt-legend">{[["≤ 10", 0], ["15", 1], ["20", 2], ["25–30", 3], ["35–40", 4], ["≥ 45", 5]].map(([l, k]) => <i key={k} className={`wt-c wt-${k}`}><span>{l}</span></i>)}<span className="ml-1 text-xs text-[var(--shell-muted)]">màu càng đậm trọng số càng cao</span></span>
      <div className="tbl-wrap"><table className="tbl wt-tbl">
        <thead><tr><th className="w-12">STT</th><th>Chức danh</th><th className="w-16">Cấp</th><th>I. An toàn</th><th>II. Chất lượng</th><th>III. Tiến độ</th><th>IV. Hiệu quả</th><th className="w-20">Cộng</th></tr></thead>
        <tbody>{data.sections.map((s, i) => <SectionRows key={s.name} no={i + 1} s={s} />)}</tbody>
      </table></div>
    </HeroDialog>
  );
}

function SectionRows({ no, s }: { no: number; s: Table["sections"][number] }) {
  return (
    <>
      <tr className="wt-sec"><td colSpan={8}>{no}. {s.name}</td></tr>
      {s.rows.map((r) => (
        <tr key={r.no}>
          <td className="text-center">{r.no}</td><td className="font-medium">{r.name}</td><td className="text-center">{r.grade}</td>
          {r.w.map((x, k) => <td key={k} className={`wt-c wt-${lvl(x)}`}><span>{x.toLocaleString("vi-VN")}</span></td>)}
          <td className={`text-center font-bold ${Math.abs(r.total - 100) > 0.01 ? "text-red-600" : ""}`}>{r.total.toLocaleString("vi-VN")}</td>
        </tr>
      ))}
    </>
  );
}
