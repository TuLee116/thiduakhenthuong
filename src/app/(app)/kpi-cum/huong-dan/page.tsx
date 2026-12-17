import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { SITE_KPI_V8 as cfg } from "@/server/kpi/site-kpi-v8";

export const dynamic = "force-dynamic";

const vn = (n: number, d = 0) => n.toLocaleString("vi-VN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** Hướng dẫn sử dụng KPI cụm công trình — số liệu lấy trực tiếp từ cấu hình mẫu V8 để luôn khớp hệ thống */
export default async function Page() {
  await guard(requireActor());
  const w = cfg.weights;
  const grading = [...cfg.grading].sort((a, b) => b.min - a.min);
  const tiers = [...cfg.kTiers].sort((a, b) => a.min - b.min);
  const count = (m: string) => cfg.criteria.filter((c) => c.method === m).length;
  const reset = cfg.criteria.filter((c) => c.resetK).map((c) => c.code).join(", ");
  const naList = cfg.criteria.filter((c) => c.allowNa).map((c) => c.code).join(", ");

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <Link href="/kpi-cum" className="text-sm no-underline">← Danh sách phiếu KPI cụm</Link>
        <h1 className="!mb-1">Hướng dẫn chấm KPI tập thể Cụm công trình</h1>
        <p className="muted text-sm">Theo mẫu V8 ({cfg.criteria.length} tiêu chí). Đợt xét có thể dùng mẫu khác — khi đó con số trên phiếu là chuẩn.</p>
      </div>

      <section className="card space-y-3">
        <h2>1. Ai làm gì</h2>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th className="w-10">Bước</th><th>Người thực hiện</th><th>Việc cần làm</th><th>Khi xong bấm</th></tr></thead>
          <tbody>
            <tr><td>1</td><td><b>BCH</b> (GĐDA/GĐĐH, CHT được phân công)</td><td>Nhập số liệu thực tế cột <b>BCH tự đánh giá</b> — nhập tay hoặc nhập file Excel mẫu V8</td><td>Gửi BKS kiểm tra</td></tr>
            <tr><td>2</td><td><b>BKS</b> kiểm tra</td><td>Số liệu BCH được điền sẵn sang cột BKS; chỉ sửa ô sai (ô sửa hiện chữ đỏ). Có thể trả lại BCH kèm lý do</td><td>Xác nhận → BLĐ</td></tr>
            <tr><td>3</td><td><b>BLĐ</b> chốt</td><td>Số liệu BKS được điền sẵn sang cột BLĐ; điều chỉnh nếu cần. Có thể trả lại BKS kiểm tra lại</td><td>Chốt phiếu</td></tr>
          </tbody>
        </table></div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">
          <li>Người được phân công do Quản trị chọn cho từng cụm khi cấu hình đợt xét (bước <i>Tiêu chí &amp; xếp loại</i>). Phiếu chỉ mở được khi đến lượt bạn — mục menu <b>KPI cụm công trình</b> có số đếm phiếu đang chờ.</li>
          <li><b>Cột BLĐ là điểm chính thức.</b> Chỉ gửi/xác nhận/chốt được khi đã nhập đủ mọi mục; hệ thống liệt kê mục còn thiếu.</li>
          <li>Phiếu đã chốt chỉ Quản trị mở lại được (kèm lý do) trước khi công bố đợt. Đợt xét chỉ công bố được khi <b>mọi phiếu KPI cụm đã chốt</b>.</li>
          <li>Mọi thao tác gửi, trả lại, chốt, mở lại đều được ghi nhật ký.</li>
        </ul>
      </section>

      <section className="card space-y-3">
        <h2>2. Nhập phiếu (6 bước trên màn hình)</h2>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
          <li><b>Thông tin cụm</b>: số HĐ đang thi công (1.4) và tổng giá trị HĐ chưa VAT (1.5, tỷ đồng) → hệ thống tự xác định quy mô và hệ số K.</li>
          <li><b>TC1 Sản lượng</b>: kế hoạch năm (2.1) và sản lượng thực hiện (2.2), tỷ đồng.</li>
          <li><b>TC2 Phạt</b>: sản lượng hoàn thành lũy kế (3.1, tỷ đồng), tổng tiền phạt (3.2, triệu đồng), phần chưa khắc phục được (3.3, triệu đồng).</li>
          <li><b>TC3 Quản lý thi công</b>: {cfg.criteria.length} tiêu chí thuộc {cfg.groups.length} nhóm ({cfg.groups.map((g) => `${g.name.toLowerCase()} ${g.max}đ`).join(", ")}). Bấm biểu tượng ⓘ để xem cách đếm.</li>
          <li><b>Quy đổi điểm</b>: hệ thống tự tính, không cần nhập.</li>
          <li><b>Kiểm tra</b>: danh sách mục còn thiếu và lỗi nghiêm trọng. Nhập đủ mới gửi được bên sau.</li>
        </ol>
        <div className="warn">
          <b>Quy ước nhập:</b> tỷ lệ nhập theo <b>%</b> (ví dụ 2,5 nghĩa là 2,5%); tiêu chí đếm số lần/số vụ không phát sinh nhập <b>0</b>; <b>ô để trống thì tiêu chí đó 0 điểm</b> (vẫn bị báo là mục còn thiếu, chưa gửi được).
          {naList && <> Tiêu chí được phép tích <b>N/A</b> khi không áp dụng: {naList} — tiêu chí N/A không tính vào mẫu số của nhóm.</>}
        </div>
        <p className="text-sm text-slate-700">Phiếu tự tính lại ngay khi nhập. Nhớ bấm <b>Lưu</b> trước khi rời trang (thanh dưới cùng báo &quot;Có thay đổi chưa lưu&quot;).</p>
      </section>

      <section className="card space-y-3">
        <h2>3. Nhập từ file Excel mẫu V8 (chỉ quản trị)</h2>
        <p className="text-sm text-slate-700">Người chấm nhập trực tiếp trên phiếu; rê chuột (hoặc bấm) vào từng ô để xem hướng dẫn như ghi chú trong file Excel gốc. Nhập / xuất Excel chỉ dành cho quản trị.</p>
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-slate-700">
          <li>Mở phiếu, bấm <b>⬆ Nhập từ file Excel mẫu V8</b>, chọn file <code>.xlsx</code>.</li>
          <li>Hệ thống đọc sheet <i>“3. Bảng chấm chi tiết”</i>, tìm phiếu có <b>mã cụm (mục 1.1)</b> trùng với cụm đang chấm và lấy đúng cột của bạn: BCH = cột G, BKS = cột I, BLĐ = cột K.</li>
          <li>Kiểm tra lại số liệu trên màn hình rồi bấm <b>Lưu</b> — file chỉ điền vào phiếu, chưa lưu.</li>
        </ol>
        <p className="text-sm text-slate-700">Thông báo <span className="rounded bg-amber-50 px-1 text-amber-800">màu vàng</span> nghĩa là mã cụm trong file không trùng (hệ thống đã lấy phiếu đầu tiên) hoặc có tiêu chí không đọc được — cần xem lại trước khi lưu.</p>
      </section>

      <section className="card space-y-3">
        <h2>4. Cách tính điểm</h2>
        <div className="ok text-center text-base"><b>Tổng điểm = TC1 × {w.tc1}% + TC2 × {w.tc2}% + TC3 × {w.tc3}%</b> (thang 100)</div>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li><b>TC1 Sản lượng</b> = thực hiện ÷ kế hoạch × 100, tối đa 100.</li>
          <li><b>TC2 Phạt</b> = mục 4.1 (tối đa {cfg.tc2.max41}đ) + mục 4.2 (tối đa {cfg.tc2.max42}đ).
            <ul className="mt-1 list-[circle] space-y-1 pl-5">
              <li>4.1 so sánh <b>tỷ lệ phạt / sản lượng</b> của cụm với ngưỡng = {cfg.tc2.thresholdCoef} × bình quân các cụm trong đợt: {cfg.tc2.max41} × (1 − tỷ lệ ÷ ngưỡng). Vì so với các cụm khác, điểm 4.1 chỉ có trên <b>bảng tổng hợp</b>; trên phiếu là điểm tạm.</li>
              <li>4.2 = {cfg.tc2.max42} × (1 − chưa khắc phục ÷ tổng phạt). Cụm không bị phạt: TC2 = 100.</li>
            </ul>
          </li>
          <li><b>TC3 Quản lý thi công</b> = tổng điểm các nhóm quy về 100, nhân hệ số K (tối đa 100). Cách chấm tiêu chí:
            <ul className="mt-1 list-[circle] space-y-1 pl-5">
              {count("TL") > 0 && <li><b>Tỷ lệ</b> ({count("TL")} tiêu chí): điểm = tối đa × min(thực tế ÷ mục tiêu, 1).</li>}
              {count("HM") > 0 && <li><b>Hạn mức</b> ({count("HM")} tiêu chí): càng ít càng tốt; vượt hạn mức = 0 điểm, vượt quá {cfg.hmFlagMultiplier} lần hạn mức là <b>lỗi nghiêm trọng</b>.</li>}
              {count("CL") > 0 && <li><b>Có/không</b> ({count("CL")} tiêu chí): phát sinh từ 1 vụ = 0 điểm, là <b>lỗi nghiêm trọng</b>.</li>}
              {count("LZ") > 0 && <li><b>DT–CP so với kế hoạch</b> ({count("LZ")} tiêu chí): ≤ 100% đạt tối đa, vượt 100% giảm tuyến tính, đến 110% còn 0 điểm; phải đủ số liệu mọi HĐ trong cụm (IV.1a ≥ số HĐ ở 1.4), thiếu → 0 điểm.</li>}
            </ul>
          </li>
        </ul>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Quy mô (tổng giá trị HĐ)</th><th className="text-right">Hệ số K</th></tr></thead>
            <tbody>{tiers.map((t, i) => {
              const next = tiers[i + 1];
              const lower = t.min ? `${t.exclusive ? "trên" : "từ"} ${vn(t.min)}` : "";
              const upper = next ? `${next.exclusive ? "đến" : "dưới"} ${vn(next.min)}` : "";
              const range = `${lower}${lower && upper ? " " : ""}${upper} tỷ`;
              return <tr key={t.label}><td><b>{t.label}</b> <span className="muted text-xs">({range})</span></td><td className="text-right tabular-nums">{vn(t.k, 2)}</td></tr>;
            })}</tbody>
          </table></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Xếp loại</th><th className="text-right">Tổng điểm</th></tr></thead>
            <tbody>
              {grading.map((g) => <tr key={g.label}><td><b>{g.label}</b></td><td className="text-right tabular-nums">≥ {vn(g.min)}</td></tr>)}
              <tr><td><b>{cfg.fallback}</b></td><td className="text-right tabular-nums">&lt; {vn(grading[grading.length - 1].min)}</td></tr>
            </tbody>
          </table></div>
        </div>
        {reset && <p className="text-sm text-slate-700">Phát sinh lỗi nghiêm trọng ở tiêu chí {reset}: hệ số K về <b>1,00</b>.</p>}
      </section>

      <section className="card space-y-3">
        <h2>5. Bảng tổng hợp và hạng xếp loại</h2>
        <ul className="list-disc space-y-1.5 pl-5 text-sm text-slate-700">
          <li>HĐQT, BKS/Quản trị và người được cấp quyền xem báo cáo toàn công ty xem <Link href="/kpi-cum/tong-hop">Bảng tổng hợp</Link> (và khung KPI cụm trên Tổng quan); xuất được Excel.</li>
          <li>Mỗi phiếu lấy cột mới nhất đã nhập; khi chưa chốt hết, bảng ghi <b>Tạm tính</b>.</li>
          <li><b>Hạng xếp loại</b>: theo điểm A từ cao xuống thấp; bằng điểm thì cùng hạng. Cụm có <b>lỗi nghiêm trọng</b> vẫn xếp hạng theo điểm và ghi rõ lỗi để <b>BLĐ xem xét</b>.</li>
        </ul>
      </section>
    </div>
  );
}
