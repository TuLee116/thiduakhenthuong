import Link from "next/link";
import { prisma } from "@/lib/db";
import DeleteCriteria from "./delete-criteria";
import { accentOf } from "../../bao-cao/visual";
import { PageIntro } from "@/components/page-intro";

export const dynamic = "force-dynamic";

type Tpl = { id: string; code: string; name: string; isDefault?: boolean; config: unknown; _count: { periods: number } };
const Star = () => <span className="badge bg-amber-100 text-amber-800">★ Mặc định</span>;

/**
 * HỆ QUY CHIẾU — sắp theo 4 giải (như Kết quả đánh giá): mỗi giải 1 thẻ gồm các mẫu đánh giá, mẫu mặc định, phiên bản,
 * số tiêu chí, số đợt đang dùng; thao tác Sửa / Đặt mặc định / Gắn chức vụ. Cuối trang: số liệu đầu kỳ (target) theo đợt.
 */
export default async function Page() {
  const [site, block, bch, essays, mappedPos] = await Promise.all([
    prisma.siteKpiTemplate.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], include: { _count: { select: { periods: true } } } }),
    prisma.blockKpiTemplate.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], include: { _count: { select: { periods: true } } } }),
    prisma.bchKpiTemplate.findMany({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }], include: { _count: { select: { periods: true } } } }),
    prisma.essayTemplate.findMany({ where: { active: true }, orderBy: { createdAt: "asc" }, include: { _count: { select: { periodsI: true, periodsU: true } } } }),
    prisma.position.findMany({ where: { active: true, isDemo: false, bchTitleNo: { not: null } }, select: { name: true, bchTitleNo: true, _count: { select: { users: { where: { active: true } } } } } }),
  ]);
  const siteInfo = (t: Tpl) => { const c = t.config as { criteria?: unknown[]; groups?: unknown[]; weights?: { tc1: number; tc2: number; tc3: number } }; return `${c.criteria?.length ?? 0} tiêu chí TC3 · ${c.groups?.length ?? 0} nhóm · tỷ trọng ${c.weights ? `${c.weights.tc1}/${c.weights.tc2}/${c.weights.tc3}` : "—"}`; };
  const blockInfo = (t: Tpl) => { const c = t.config as { units?: { criteria?: unknown[] }[] }; return `${c.units?.length ?? 0} Khối · ${c.units?.reduce((s, u) => s + (u.criteria?.length ?? 0), 0) ?? 0} tiêu chí`; };
  const bchTitles = (t: Tpl) => ((t.config as { titles?: { no: number; name: string; section: string; grade: string; criteria?: unknown[] }[] }).titles ?? []);
  const essayInfo = (e: (typeof essays)[number]) => { const c = e.config as { sections?: { questions?: unknown[] }[] }; return `${c.sections?.length ?? 0} mục · ${c.sections?.reduce((n, s) => n + (s.questions?.length ?? 0), 0) ?? 0} câu · dùng ở ${e._count.periodsI + e._count.periodsU} đợt`; };

  const Row = ({ t, info, actions }: { t: Tpl; info: string; actions: React.ReactNode }) => (
    <li className="hqc-row">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2"><b>{t.name}</b>{t.isDefault && <Star />}</div>
        <div className="text-xs text-[var(--shell-muted)]">{t.code} · {info} · dùng ở {t._count.periods} đợt</div>
      </div>
      <div className="flex flex-wrap gap-1.5">{actions}</div>
    </li>
  );
  const Essay = ({ e }: { e: (typeof essays)[number] }) => (
    <li className="hqc-row">
      <div className="min-w-0 flex-1"><b>{e.name}</b><div className="text-xs text-[var(--shell-muted)]">{e.code} · {essayInfo(e)}</div></div>
      <div className="flex flex-wrap gap-1.5">
        <Link className="btn btn-sm no-underline" href={`/quan-tri/tieu-chi/tu-luan/${e.id}`}>Xem / sửa</Link>
        <Link className="btn btn-sm no-underline" href={`/quan-tri/tieu-chi/tu-luan/moi?from=${e.id}`}>Sao chép</Link>
        <DeleteCriteria url={`/api/admin/criteria/essay?id=${e.id}`} label="Xoá" name={e.name} />
      </div>
    </li>
  );
  const Card = ({ no, title, sub, children, head }: { no: number; title: string; sub: string; children: React.ReactNode; head?: React.ReactNode }) => (
    <section id={`giai-${no}`} className="hqc-card" style={{ "--aw": accentOf(no) } as React.CSSProperties}>
      <div className="hqc-h"><span className="hqc-no">{no}</span><div className="min-w-0 flex-1"><h2 className="!mb-0">{title}</h2><div className="text-xs text-[var(--shell-muted)]">{sub}</div></div>{head}</div>
      {children}
    </section>
  );
  const indiv = essays.filter((e) => e.kind !== "UNIT"), unit = essays.filter((e) => e.kind === "UNIT");

  return (
    <>
      <div>
        <PageIntro title="Hệ quy chiếu" lead="Mẫu đánh giá cho 4 giải. Mẫu ★ Mặc định được chọn sẵn khi tạo đợt mới."
          help={[<>Sửa mẫu tạo phiên bản mới — phiếu đã lập giữ bản cũ, điểm đã chấm không đổi.</>]} />
      </div>
      <nav className="hqc-nav">
        {[[1, "Tập thể Công trình"], [2, "Tập thể Khối Phòng/Ban"], [3, "Cá nhân Công trình"], [4, "Cá nhân Khối Phòng/Ban"]].map(([n, l]) => <a key={n} href={`#giai-${n}`} style={{ "--aw": accentOf(n as number) } as React.CSSProperties}><b>{n}</b>{l}</a>)}
        <a href="#so-lieu"><b>⚑</b>Số liệu đầu kỳ (target)</a>
      </nav>

      <Card no={1} title="Giải Tập thể Công trình — KPI cụm công trình" sub="TC1 sản lượng · TC2 biên bản phạt · TC3 An toàn – Chất lượng – Tiến độ – Hiệu quả; thang điểm, hệ số K"
        head={<Link className="btn btn-sm no-underline" href="/quan-tri/tieu-chi/mau-kpi">Danh sách mẫu · đặt mặc định</Link>}>
        <ul className="hqc-list">{site.map((t) => <Row key={t.id} t={t} info={siteInfo(t)} actions={<Link className="btn btn-sm btn-primary no-underline" href={`/quan-tri/tieu-chi/mau-kpi/sua?kind=site&id=${t.id}`}>✎ Sửa</Link>} />)}</ul>
      </Card>

      <Card no={2} title="Giải Tập thể Khối Phòng/Ban — KPI Khối văn phòng" sub="Tiêu chí 01 theo kế hoạch năm · Tiêu chí 02 bình chọn phòng ban · Tiêu chí 03 theo Khối; phiếu tự luận tập thể (nếu dùng)"
        head={<Link className="btn btn-sm no-underline" href="/quan-tri/tieu-chi/mau-kpi">Danh sách mẫu · đặt mặc định</Link>}>
        <ul className="hqc-list">{block.map((t) => <Row key={t.id} t={t} info={blockInfo(t)} actions={<Link className="btn btn-sm btn-primary no-underline" href={`/quan-tri/tieu-chi/mau-kpi/sua?kind=block&id=${t.id}`}>✎ Sửa</Link>} />)}</ul>
        <div className="hqc-sub"><span>Phiếu tự luận tập thể phòng ban</span><Link className="btn btn-sm no-underline" href="/quan-tri/tieu-chi/tu-luan/moi?kind=UNIT">+ Mẫu tập thể</Link></div>
        {unit.length ? <ul className="hqc-list">{unit.map((e) => <Essay key={e.id} e={e} />)}</ul> : <p className="text-sm text-[var(--shell-muted)]">Chưa có mẫu tự luận tập thể.</p>}
      </Card>

      <Card no={3} title="Giải Cá nhân Công trình — KPI cá nhân theo chức danh" sub="Mỗi chức danh 1 bộ tiêu chí; người được đề xuất chấm theo bộ của chức danh mình (gắn chức vụ → chức danh)"
        head={<Link className="btn btn-sm no-underline" href="/quan-tri/tieu-chi/mau-kpi">Danh sách mẫu · đặt mặc định</Link>}>
        <ul className="hqc-list">
          {bch.map((t) => {
            const titles = bchTitles(t);
            const missing = titles.filter((x) => !mappedPos.some((p) => p.bchTitleNo === x.no)).length;
            return (
              <li key={t.id} className="hqc-row hqc-row--col">
                <div className="flex w-full flex-wrap items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2"><b>{t.name}</b>{t.isDefault && <Star />}{missing > 0 && <span className="badge bg-amber-100 text-amber-800">{missing} chức danh chưa gắn chức vụ</span>}</div>
                    <div className="text-xs text-[var(--shell-muted)]">{t.code} · {titles.length} chức danh · {titles.reduce((s, x) => s + (x.criteria?.length ?? 0), 0)} tiêu chí · dùng ở {t._count.periods} đợt</div>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Link className="btn btn-sm btn-primary no-underline" href={`/quan-tri/tieu-chi/kpi-bch/${t.id}/sua`}>✎ Sửa</Link>
                    <Link className="btn btn-sm no-underline" href={`/quan-tri/tieu-chi/kpi-bch/${t.id}`}>Gắn chức vụ</Link>
                  </div>
                </div>
                <details className="hqc-det">
                  <summary>Xem {titles.length} chức danh</summary>
                  <div className="tbl-wrap max-h-[55vh] overflow-auto">
                    <table className="tbl text-sm">
                      <thead><tr><th className="w-10">#</th><th>Chức danh</th><th>Cấp</th><th>Tiêu chí</th><th>Áp dụng cho chức vụ</th><th /></tr></thead>
                      <tbody>
                        {titles.map((x) => {
                          const ps = mappedPos.filter((p) => p.bchTitleNo === x.no);
                          return (
                            <tr key={x.no}>
                              <td>{String(x.no).padStart(2, "0")}</td>
                              <td><b>{x.name}</b><div className="text-xs text-[var(--shell-muted)]">{x.section}</div></td>
                              <td>{x.grade}</td><td>{x.criteria?.length ?? 0}</td>
                              <td className="text-xs">{ps.length ? ps.map((p) => `${p.name} (${p._count.users} người)`).join(" · ") : <span className="text-amber-700">chưa gắn chức vụ</span>}</td>
                              <td><Link className="btn btn-sm no-underline" href={`/quan-tri/tieu-chi/kpi-bch/${t.id}?t=${x.no}`}>Xem</Link></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </details>
              </li>
            );
          })}
        </ul>
      </Card>

      <Card no={4} title="Giải Cá nhân Khối Phòng/Ban — phiếu tự luận cá nhân văn phòng" sub="Đại diện Khối/Ban đề xuất người và điền phiếu; quy trình 3 cấp"
        head={<Link className="btn btn-sm no-underline" href="/quan-tri/tieu-chi/tu-luan/moi?kind=INDIVIDUAL">+ Mẫu cá nhân</Link>}>
        {indiv.length ? <ul className="hqc-list">{indiv.map((e) => <Essay key={e.id} e={e} />)}</ul> : <p className="text-sm text-[var(--shell-muted)]">Chưa có mẫu — bấm “+ Mẫu cá nhân” (có sẵn nội dung gợi ý để sửa).</p>}
      </Card>

      <section id="so-lieu" className="hqc-card hqc-card--target">
        <div className="hqc-h"><span className="hqc-no">⚑</span><div className="min-w-0 flex-1"><h2 className="!mb-0">Số liệu đầu kỳ (target) theo đợt</h2>
          <div className="text-xs text-[var(--shell-muted)]">Ban Kiểm soát cố định cho từng đợt: Thông tin cụm công trình (số công trình, giá trị HĐ, kế hoạch / sản lượng, biên bản phạt, giải trình), kế hoạch năm của Khối, giới hạn đề xuất khen thưởng</div></div>
          <Link className="btn btn-sm btn-primary no-underline" href="/quan-tri/dot-xet/so-lieu">Nhập số liệu đầu kỳ →</Link></div>
      </section>
    </>
  );
}
