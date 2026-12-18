/** Khung "A. THÔNG TIN …" dạng form Excel: ô đánh số, nhãn xám, giá trị đậm (thông tin cố định — chỉ xem; ô nhập thì tô vàng) */
export function XfInfo({ title, cells, note }: { title: string; cells: [number, string, React.ReactNode][]; note?: React.ReactNode }) {
  return (
    <section className="card space-y-3">
      <h2 className="xf-h">{title}</h2>
      <div className="xf-info">{cells.map(([no, l, v]) => <div key={no} className="xf-cell"><span className="xf-no">{no}</span><span className="xf-l">{l}</span><span className="xf-v">{v}</span></div>)}</div>
      {note && <p className="text-xs text-[var(--shell-muted)]">{note}</p>}
    </section>
  );
}
export const XfSwatch = () => <span className="xf-swatch" />;
