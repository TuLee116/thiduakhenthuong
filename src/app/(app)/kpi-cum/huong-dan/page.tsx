import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { prisma } from "@/lib/db";
import { siteKpiConfigSchema, SITE_KQ, type SiteKpiConfig } from "@/server/kpi/site-kpi";
import { SITE_KPI_V8 } from "@/server/kpi/site-kpi-v8";

export const dynamic = "force-dynamic";

const vn = (n: number, d = 2) => n.toLocaleString("vi-VN", { maximumFractionDigits: d });
const pct = (n: number) => `${vn(n * 100)}%`;

/** Mẫu KPI cụm đang dùng: đợt xét thật mới nhất có KPI cụm (bỏ qua đợt mô phỏng) → mẫu mặc định → mẫu dự phòng trong mã */
async function currentConfig(): Promise<{ cfg: SiteKpiConfig; period: string | null }> {
  const p = await prisma.period.findFirst({ where: { siteKpiTemplateId: { not: null }, isDemo: false }, orderBy: { createdAt: "desc" }, select: { name: true, siteKpiTemplate: { select: { config: true } } } });
  const fromPeriod = p?.siteKpiTemplate ? siteKpiConfigSchema.safeParse(p.siteKpiTemplate.config) : null;
  if (fromPeriod?.success) return { cfg: fromPeriod.data, period: p!.name };
  const t = await prisma.siteKpiTemplate.findFirst({ where: { active: true }, orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }], select: { config: true } });
  const fromTpl = t ? siteKpiConfigSchema.safeParse(t.config) : null;
  return { cfg: fromTpl?.success ? fromTpl.data : SITE_KPI_V8, period: null };
}

/** Hướng dẫn chấm KPI tập thể Cụm công trình — mọi con số lấy từ mẫu đang dùng nên luôn khớp phiếu */
export default async function Page() {
  await guard(requireActor());
  const { cfg, period } = await currentConfig();
  const v = cfg.v18;
  const w = cfg.weights;
  const grading = [...cfg.grading].sort((a, b) => b.min - a.min);
  const tiers = [...cfg.kTiers].sort((a, b) => a.min - b.min);
  const nameOf = (code: string) => cfg.criteria.find((c) => c.code === code)?.short || cfg.criteria.find((c) => c.code === code)?.name || code;
  const listCodes = (codes: string[]) => codes.map((c) => `${c} (${nameOf(c)})`).join("; ");
  const reset = cfg.criteria.filter((c) => c.resetK).map((c) => c.code);
  const unit = v?.penaltyUnit === "trieu" ? "triệu đồng" : "tỷ đồng";
  const bands = v ? [...v.tc1Bands].sort((a, b) => b.min - a.min) : [];
  const b24 = v ? [...v.b24].sort((a, b) => a.max - b.max) : [];
  const b25 = v ? [...v.b25].sort((a, b) => b.min - a.min) : [];
  const methodText: Record<string, string> = {
    TL: v ? `Tỷ lệ so với mục tiêu: dưới ${pct(v.tlMin)} = 0 điểm; từ ${pct(v.tlMin)}: điểm = điểm tối đa × thực tế ÷ mục tiêu; đạt mục tiêu = đủ điểm.` : "Tỷ lệ so với mục tiêu: điểm = điểm tối đa × min(thực tế ÷ mục tiêu, 1).",
    HM: "Đếm số lần trong hạn mức: điểm = điểm tối đa × (1 − số lần ÷ (hạn mức + 1)); vượt hạn mức = 0 điểm.",
    CL: "Lỗi nghiêm trọng: 0 vụ đủ điểm; từ 1 vụ = 0 điểm.",
    LZ: "DT–CP so với TĐ2: đến 100% đủ điểm; vượt 100% giảm dần, từ 110% = 0 điểm; thiếu số liệu công trình nào trong cụm (IV.1a) = 0 điểm.",
  };
  const methods = [...new Set(cfg.criteria.map((c) => c.method))];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href="/kpi-cum" className="text-sm no-underline">← Danh sách phiếu KPI cụm</Link>
        <h1 className="!mb-1">Hướng dẫn chấm KPI tập thể Cụm công trình</h1>
        <p className="muted text-sm">{period ? <>Theo phiếu của đợt <b>{period}</b>. </> : null}Mọi con số dưới đây lấy từ phiếu đang dùng; khi có khác biệt, con số trên phiếu là chuẩn.</p>
      </div>

      <section className="card space-y-3">
        <h2>1. Ai làm gì</h2>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th className="w-10">Bước</th><th>Người thực hiện</th><th>Việc cần làm</th><th>Khi xong bấm</th></tr></thead>
          <tbody>
            <tr><td>1</td><td><b>Cấp 1</b> – BCH cụm (đại diện cụm được phân công)</td><td>Nhập số liệu và diễn giải ở cột <b>BCH tự đánh giá</b>, trực tiếp trên phiếu</td><td>Gửi BKS kiểm tra</td></tr>
            <tr><td>2</td><td><b>Cấp 2</b> – Ban Kiểm soát</td><td>Số liệu Cấp 1 được điền sẵn sang cột BKS; sửa ô sai và ghi căn cứ (ô sửa hiện chữ đỏ). Có thể trả lại Cấp 1 kèm lý do</td><td>Gửi Lãnh đạo</td></tr>
            <tr><td>3</td><td><b>Cấp 3</b> – Ban Lãnh đạo</td><td>Số liệu BKS được điền sẵn sang cột Lãnh đạo; điều chỉnh nếu cần, ghi căn cứ. Có thể trả lại BKS</td><td>Chốt phiếu</td></tr>
          </tbody>
        </table></div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>Phiếu chỉ mở được khi đến lượt bạn; mục menu <b>Tập thể Công trình</b> có số đếm phiếu đang chờ.</li>
          <li>Cấp 1 chỉ thấy cột của mình, không thấy số BKS và Lãnh đạo đã sửa.</li>
          <li><b>Cột Lãnh đạo là điểm chính thức.</b> Chỉ gửi / chốt được khi đã nhập đủ; hệ thống liệt kê mục còn thiếu.</li>
          <li>Phiếu đã chốt chỉ quản trị mở lại được (kèm lý do) trước khi công bố đợt. Mọi thao tác gửi, trả lại, chốt, mở lại đều ghi nhật ký.</li>
        </ul>
      </section>

      <section className="card space-y-3">
        <h2>2. Các phần trên phiếu</h2>
        {v ? (
          <ol className="list-decimal space-y-2 pl-5 text-sm text-slate-700">
            <li><b>Thông tin cụm</b> (BKS thiết lập, ô khoá): số công trình đang thi công, giá trị hợp đồng của cụm → hệ thống xác định quy mô và <b>hệ số K</b>; người đứng đầu cụm.</li>
            <li><b>Tiêu chí 01 – Sản lượng</b> ({w.tc1}% tỷ trọng):
              <ul className="mt-1 list-[circle] space-y-1 pl-5">
                <li><b>1.1</b> Kế hoạch sản lượng năm và <b>1.2</b> Sản lượng thực hiện trong năm: BCH cung cấp ({unit}).</li>
                <li><b>1.1a</b> Cụm không ký cam kết sản lượng: tích ô nếu có (Tiêu chí 01 không áp dụng).</li>
                <li><b>1.3</b> Tỷ lệ thực hiện / kế hoạch: hệ thống tự tính.</li>
                <li><b>1.4</b> BKS đánh giá giải trình khi chưa đạt kế hoạch.</li>
              </ul>
            </li>
            <li><b>Tiêu chí 02 – Biên bản phạt của CĐT</b> ({w.tc2}% tỷ trọng):
              <ul className="mt-1 list-[circle] space-y-1 pl-5">
                <li><b>2.1</b> bằng mục 1.2, không nhập lại.</li>
                <li><b>2.2</b> Tổng giá trị biên bản phạt và <b>2.3</b> Phạt chưa / không khắc phục được: BCH cung cấp ({unit}); không phát sinh ghi 0.</li>
                <li><b>2.4</b>, <b>2.5</b>: hệ thống tự tính. <b>2.6</b> Gởi báo cáo giải trình đúng hạn: chọn Có / Không (chỉ khi bị phạt).</li>
              </ul>
            </li>
            <li><b>Tiêu chí 03 – An toàn · Chất lượng · Tiến độ · Hiệu quả</b> ({w.tc3}% tỷ trọng): {cfg.criteria.length} tiêu chí, nhập số thực tế và diễn giải từng dòng (bảng ở mục 4).</li>
            <li><b>Kết quả</b>: hệ thống tự tính điểm, xếp loại và liệt kê mục còn thiếu.</li>
          </ol>
        ) : (
          <p className="text-sm text-slate-700">Phiếu gồm Thông tin cụm, Tiêu chí 01 Sản lượng, Tiêu chí 02 Phạt, Tiêu chí 03 Quản lý thi công và phần Kết quả do hệ thống tự tính.</p>
        )}
        <div className="warn text-sm">
          <b>Quy ước nhập:</b> tỷ lệ nhập theo <b>%</b>; tiêu chí đếm số lần / số vụ không phát sinh nhập <b>0</b>; ô bỏ trống bị báo là còn thiếu, chưa gửi được.
          Rê chuột (hoặc bấm) vào ô để xem cách nhập và cách tính điểm của từng dòng. Hệ thống <b>tự lưu nháp</b> trên máy khi đang nhập; nhớ bấm <b>Lưu</b> hoặc <b>Gửi</b> để ghi lên hệ thống.
        </div>
      </section>

      <section className="card space-y-3">
        <h2>3. Cách tính điểm</h2>
        <div className="ok text-center text-base">
          <b>Tổng điểm = Tiêu chí 01 {v?.tc1Points ? `(tối đa ${vn(w.tc1)} điểm)` : `× ${w.tc1}%`} + Tiêu chí 02 × {w.tc2}% + Tiêu chí 03 × {w.tc3}%</b> (thang 100)
        </div>
        {v ? (
          <>
            <h3 className="text-sm font-semibold">Tiêu chí 01 – theo tỷ lệ thực hiện / kế hoạch</h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {bands.map((b, i) => <span key={b.min} className="badge">{i === 0 ? `≥ ${pct(b.min)}` : `${pct(b.min)} – <${pct(bands[i - 1].min)}`} → {vn(b.score)}</span>)}
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li>Chưa đạt 100% nhưng BKS đánh giá giải trình <b>phù hợp</b>: cộng {pct(v.tc1Bonus)} số điểm đạt ở mốc (không vượt điểm tối đa).</li>
              <li>Cụm không ký cam kết: Tiêu chí 01 không áp dụng, tổng điểm quy đổi theo Tiêu chí 02 và 03; kết quả <b>{SITE_KQ.noCommit}</b>.</li>
            </ul>

            <h3 className="text-sm font-semibold">Tiêu chí 02 – biên bản phạt của CĐT (thang 100)</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>2.4 Tỷ lệ phạt chưa khắc phục / sản lượng</th><th className="text-right">Điểm</th></tr></thead>
                <tbody>
                  {b24.map((b, i) => <tr key={b.max}><td>{i === 0 && b.max === 0 ? "Không còn phạt chưa khắc phục" : `đến ${pct(b.max)}`}</td><td className="text-right tabular-nums">{vn(b.score)}</td></tr>)}
                  <tr><td>trên {pct(b24[b24.length - 1]?.max ?? 0)}</td><td className="text-right tabular-nums">{vn(v.over24)}</td></tr>
                </tbody>
              </table></div>
              <div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>2.5 Tỷ lệ đã khắc phục</th><th className="text-right">Điểm</th></tr></thead>
                <tbody>
                  {b25.map((b) => <tr key={b.min}><td>{b.min >= 1 ? "Khắc phục hết" : `từ ${pct(b.min)}`}</td><td className="text-right tabular-nums">{vn(b.score)}</td></tr>)}
                  <tr><td>trên 0%</td><td className="text-right tabular-nums">{vn(v.partial25)}</td></tr>
                  <tr><td>Chưa khắc phục khoản nào</td><td className="text-right tabular-nums">{vn(v.zero25)}</td></tr>
                </tbody>
              </table></div>
            </div>
            <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
              <li>Tiêu chí 02 = 2.4 + 2.5. Cụm không bị phạt: Tiêu chí 02 = 100 điểm.</li>
              <li>Không gởi báo cáo giải trình đúng hạn (2.6 = Không): Tiêu chí 02 × {pct(v.lateFactor)}.</li>
            </ul>
          </>
        ) : null}

        <h3 className="text-sm font-semibold">Tiêu chí 03 – quản lý thi công</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          {methods.map((m) => <li key={m}>{methodText[m]}</li>)}
          <li>Điểm nhóm = tổng điểm các tiêu chí quy về điểm nhóm; tiêu chí Không áp dụng không tính vào mẫu số. Tiêu chí 03 = tổng các nhóm × hệ số K{v ? ` (K tối đa ${vn(v.kMax)})` : ""}, không vượt 100.</li>
          {reset.length > 0 && <li>Phát sinh lỗi ở {reset.join(", ")}: hệ số K về <b>1,00</b>.</li>}
        </ul>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Quy mô cụm (giá trị hợp đồng)</th><th className="text-right">Hệ số K</th></tr></thead>
          <tbody>{tiers.map((t, i) => {
            const next = tiers[i + 1];
            const lower = t.min ? `${t.exclusive ? "trên" : "từ"} ${vn(t.min, 0)}` : "";
            const upper = next ? `${next.exclusive ? "đến" : "dưới"} ${vn(next.min, 0)}` : "";
            return <tr key={t.label}><td><b>{t.label}</b> <span className="muted text-xs">({lower && upper ? `${lower} – ${upper}` : lower || upper} tỷ đồng)</span></td><td className="text-right tabular-nums">{vn(Math.min(t.k, v?.kMax ?? t.k))}</td></tr>;
          })}</tbody>
        </table></div>
      </section>

      <section className="card space-y-3">
        <h2>4. Danh sách tiêu chí 03</h2>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Mã</th><th>Tiêu chí</th><th>ĐVT</th><th className="text-right">Hạn mức / mục tiêu</th><th className="text-right">Điểm tối đa</th></tr></thead>
          <tbody>
            {cfg.groups.map((g) => [
              <tr key={g.code} className="font-semibold"><td>{g.code}</td><td colSpan={3}>{g.name}</td><td className="text-right tabular-nums">{vn(g.max)}</td></tr>,
              ...cfg.criteria.filter((c) => c.group === g.code).map((c) => (
                <tr key={c.code}>
                  <td className="tabular-nums">{c.code}</td>
                  <td>{c.short || c.name}{c.allowNa && <span className="muted text-xs"> · BKS / Lãnh đạo được chọn Không áp dụng</span>}{v?.autoRatio === c.code && <span className="muted text-xs"> · hệ thống tự tính</span>}</td>
                  <td>{c.unit}</td>
                  <td className="text-right tabular-nums">{c.method === "TL" || c.method === "LZ" ? pct(c.target) : vn(c.target)}</td>
                  <td className="text-right tabular-nums">{vn(c.maxScore)}</td>
                </tr>
              )),
            ])}
          </tbody>
        </table></div>
      </section>

      <section className="card space-y-3">
        <h2>5. Kết quả và xếp hạng</h2>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Kết quả</th><th>Điều kiện</th></tr></thead>
          <tbody>
            {grading.map((g) => <tr key={g.label}><td><b>{g.label}</b></td><td>Tổng điểm ≥ {vn(g.min)}{v ? ", không phát sinh lỗi nghiêm trọng" : ""}</td></tr>)}
            <tr><td><b>{cfg.fallback}</b></td><td>Tổng điểm dưới {vn(grading[grading.length - 1].min)}{v?.noAward.length ? <>; hoặc phát sinh lỗi {listCodes(v.noAward)}</> : null}</td></tr>
            {v?.pending.length ? <tr><td><b>{SITE_KQ.pending}</b></td><td>Phát sinh lỗi {listCodes(v.pending)}</td></tr> : null}
            {v && <tr><td><b>{SITE_KQ.noCommit}</b></td><td>Cụm không ký cam kết sản lượng</td></tr>}
            {v && <tr><td><b>{SITE_KQ.none}</b></td><td>Chưa nhập đủ Tiêu chí 03</td></tr>}
          </tbody>
        </table></div>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li><Link href="/kpi-cum/tong-hop">Bảng tổng hợp</Link> lấy cột mới nhất đã nhập của mỗi phiếu; khi chưa chốt hết, bảng ghi <b>Tạm tính</b>.</li>
          <li>Xếp hạng theo tổng điểm từ cao xuống thấp; bằng điểm thì cùng hạng.</li>
        </ul>
      </section>
    </div>
  );
}
