import Link from "next/link";
import { Role } from "@prisma/client";
import { canAdmin, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { env } from "@/lib/env";
import { PASSWORD_MIN } from "@/lib/password";
import { ALLOWED_TYPES } from "@/lib/storage";
import { canOpen, POLICY_KEYS } from "@/server/services/access";
import { hasSiteKpiAccess } from "@/server/services/site-kpi-sheets";
import { hasBchAccess } from "@/server/services/bch-kpi-sheets";

export const dynamic = "force-dynamic";

/** Hướng dẫn sử dụng chung — hiện phần theo vai trò của người đang xem; con số lấy từ cấu hình hệ thống */
export default async function Page() {
  const a = await guard(requireActor());
  const admin = canAdmin(a, "any");
  // Quản trị thấy mọi phần (để hướng dẫn lại người dùng); người khác thấy phần đúng vai trò
  const has = (r: Role) => admin || (r === Role.BOARD ? false : a.roles.has(r));
  const board = a.roles.has(Role.BOARD) && !admin;
  const [bks0, kpi0, bch0] = await Promise.all([canOpen(a, POLICY_KEYS.BKS), hasSiteKpiAccess(a), hasBchAccess(a)]);
  const bks = bks0 || admin, kpi = kpi0 || admin, bch = bch0 || admin;
  const exts = Object.values(ALLOWED_TYPES).flat().map((x) => x.slice(1).toUpperCase()).join(", ");
  const toc = [
    ["quy-trinh-moi", "Quy trình đánh giá 3 cấp", true],
    ["bat-dau", "Bắt đầu: đăng nhập, mật khẩu", true],
    ["tu-danh-gia", "Tự đánh giá & nộp hồ sơ", !board],
    ["duyet", "Duyệt hồ sơ (CBQL/BCH)", has(Role.MANAGER)],
    ["chot", "Chốt kết quả", has(Role.FINALIZER)],
    ["phong-ban", "Phiếu phòng ban & bình chọn (BĐH)", has(Role.FUNCTIONAL_BOARD)],
    ["kpi-cum", "KPI cụm công trình", kpi],
    ["kpi-bch", "KPI cá nhân Ban chỉ huy", bch],
    ["theo-doi", "Theo dõi, đôn đốc, báo cáo", bks || board || has(Role.REPORT_VIEWER)],
    ["quan-tri", "Quản trị: triển khai đợt xét", admin],
  ].filter(([, , show]) => show) as [string, string, boolean][];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="!mb-1">Hướng dẫn sử dụng</h1>
        <p className="muted text-sm">{admin ? "Bạn là quản trị nên thấy đủ mọi phần; người dùng khác chỉ thấy phần đúng vai trò của họ." : "Hiện các phần đúng với vai trò của bạn."} Cần hỗ trợ: liên hệ Ban Kiểm soát.</p>
      </div>
      <nav className="card flex flex-wrap gap-2 text-sm" aria-label="Mục lục">
        {toc.map(([id, t], i) => <a key={id} href={`#${id}`} className="btn btn-sm no-underline">{i + 1}. {t}</a>)}
      </nav>

      <Sec id="quy-trinh-moi" title="Quy trình đánh giá (đại diện đơn vị – 3 cấp)">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li><b>Chỉ tài khoản đánh giá</b> (đại diện cụm / phòng ban, Ban Kiểm soát, Ban Lãnh đạo, HĐQT, quản trị) được đăng nhập. CBNV là danh sách được đánh giá, không tự đánh giá. Lần đầu đăng nhập: nhập ID, để trống mật khẩu rồi tự đặt mật khẩu.</li>
          <li><b>Công trình (15 cụm):</b> đại diện cụm (Cấp 1) vào <Link href="/de-xuat">Đề xuất & đánh giá</Link>, bấm <b>“+ Đề xuất & chấm”</b> cho từng người → chấm theo <b>bộ KPI của chức danh</b> người đó (33 bộ). Đại diện cụm cũng lập <b>phiếu KPI cụm</b> của cụm mình.</li>
          <li><b>Văn phòng (7 phòng ban):</b> đại diện Khối/Ban lập <b>phiếu tập thể phòng ban</b> và <b>“+ Đề xuất & điền”</b> phiếu tự luận cho từng người được đề xuất.</li>
          <li><b>Cấp 2 – Ban Kiểm soát:</b> nhận sẵn kết quả cấp 1, giữ nguyên hoặc điều chỉnh (ghi căn cứ), rồi <b>Gửi Lãnh đạo xác nhận</b>; trả lại cấp 1 nếu cần.</li>
          <li><b>Cấp 3 – Ban Lãnh đạo:</b> <b>Xác nhận & chốt</b> — kết quả chính thức bằng cấp 2 (không sửa số liệu); trả lại BKS nếu cần.</li>
          <li><b>Tổng quan, Báo cáo</b> chỉ dành cho Ban Kiểm soát và HĐQT. Mỗi đại diện chỉ thấy và chỉ chấm trong đơn vị của mình.</li>
          {admin && <li><b>Quản trị chuẩn bị đợt:</b> Tổ chức → chọn đại diện cho từng cụm / Khối-Ban (hoặc Tài khoản → Vai trò → Cấp 1 kèm đơn vị) · Hệ quy chiếu → gắn chức vụ cho 33 bộ KPI, tạo mẫu phiếu tự luận · Đợt xét → Bước 3: chọn BKS (cấp 2), Lãnh đạo (cấp 3), mẫu KPI chức danh, KPI cụm, phiếu tự luận → Kiểm tra & mở đợt.</li>}
        </ol>
      </Sec>

      <Sec id="bat-dau" title="Bắt đầu: đăng nhập, mật khẩu">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li><b>ID đăng nhập</b> là phần trước dấu @ của email công ty (vd <code>nguyenvana</code>). Email khác thì nhập đầy đủ.</li>
          <li>Lần đầu dùng <b>mật khẩu tạm</b> do quản trị cấp — hiệu lực <b>{env.tempPasswordHours} giờ</b>. Hệ thống yêu cầu đổi ngay: tối thiểu <b>{PASSWORD_MIN} ký tự</b>, có chữ thường, chữ hoa, số và ký tự đặc biệt, không chứa ID.</li>
          <li>Sai mật khẩu 5 lần → tạm khóa 15 phút. Quên mật khẩu hoặc mật khẩu tạm hết hạn: nhờ quản trị <b>cấp lại mã tạm</b>.</li>
          <li>Đăng nhập xong vào <b>Tổng quan</b>: khung <b>Việc của tôi</b> và chuông 🔔 ở góc trên liệt kê việc đang chờ bạn, kèm hạn nộp (tô vàng khi còn ≤ 3 ngày hoặc đã quá hạn).</li>
          <li>Nút ☀/☾ góc trên đổi giao diện sáng/tối. Dùng được trên điện thoại.</li>
        </ol>
      </Sec>

      {!board && (
        <Sec id="tu-danh-gia" title="Tự đánh giá & nộp hồ sơ">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Mở hồ sơ từ <b>Việc của tôi</b> hoặc menu <Link href="/tu-danh-gia">Tự đánh giá</Link>.</li>
            <li>Nhập cột <b>Tự chấm</b> cho từng tiêu chí. Có 3 kiểu nhập:
              <ul className="mt-1 list-[circle] space-y-1 pl-5">
                <li><b>Nhập điểm</b> trực tiếp, từ 0 đến điểm tối đa.</li>
                <li><b>Tỷ lệ</b>: nhập tử số và mẫu số (vd 18/20) — hệ thống tự quy đổi điểm.</li>
                <li><b>Theo mốc</b>: nhập giá trị đạt được — hệ thống tra mốc ra điểm.</li>
              </ul>
              Tiêu chí có ô <b>N/A</b> được bỏ qua khi không áp dụng với bạn.
            </li>
            <li><b>Minh chứng</b>: tải tệp {exts}, tối đa {env.evidenceMaxMb} MB/tệp, 30 tệp/hồ sơ. Tiêu chí ghi <i>Bắt buộc minh chứng</i> phải có tệp mới gửi được.</li>
            <li>Bấm <b>Lưu nháp</b> để lưu giữa chừng; xong thì <b>Gửi duyệt</b>. Sau khi gửi bạn không sửa được nữa.</li>
            <li>Chỉ nộp được <b>trước hạn nộp</b> của đợt. Bị <b>trả bổ sung</b>: đọc lý do, sửa rồi gửi lại — hồ sơ đi lại từ cấp duyệt đầu tiên.</li>
            <li>Kết quả chính thức xem được sau khi đợt xét được <b>công bố</b>.</li>
          </ol>
        </Sec>
      )}

      {has(Role.MANAGER) && (
        <Sec id="duyet" title="Duyệt hồ sơ (CBQL/BCH)">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Menu <Link href="/danh-gia-nhan-su">Đánh giá nhân sự</Link> liệt kê hồ sơ đang chờ bạn (số đếm trên menu).</li>
            <li>Mở hồ sơ, xem điểm tự chấm và minh chứng, nhập điểm ở <b>cột cấp của bạn</b>.</li>
            <li><b>Xác nhận & chuyển tiếp</b> (ý kiến không bắt buộc) — hồ sơ sang cấp tiếp theo hoặc người chốt; hoặc <b>Trả bổ sung</b> (bắt buộc lý do) — hồ sơ về lại người lập.</li>
            <li>Hồ sơ chờ quá lâu sẽ hiện tên bạn trong danh sách đôn đốc của Ban Kiểm soát.</li>
          </ol>
        </Sec>
      )}

      {has(Role.FINALIZER) && (
        <Sec id="chot" title="Chốt kết quả">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Menu <Link href="/cho-chot">Hồ sơ chờ chốt</Link>: hồ sơ cá nhân và phiếu phòng ban đã qua các cấp duyệt.</li>
            <li>Xem điểm các cấp, bấm <b>Chốt kết quả</b> — hồ sơ khóa lại; hoặc <b>Trả bổ sung</b> kèm lý do.</li>
            <li>Chốt nhầm: mở hồ sơ, bấm <b>Mở lại</b> (bắt buộc lý do, ghi nhật ký) — chỉ người đã chốt làm được và chỉ trước khi đợt xét được công bố.</li>
          </ol>
        </Sec>
      )}

      {has(Role.FUNCTIONAL_BOARD) && (
        <Sec id="phong-ban" title="Phiếu phòng ban & bình chọn (BĐH)">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Menu <Link href="/danh-gia-phong-ban">Đánh giá phòng ban</Link>: chấm phiếu tập thể các phòng ban được phân công, rồi gửi người chốt.</li>
            <li><b>Bình chọn phòng/ban/khối</b> (nếu đợt có): mở từ <b>Việc của tôi</b>, chấm theo thể lệ hiển thị trên phiếu, bấm gửi. Mỗi người chỉ bình chọn một lần, phiếu đã gửi không sửa được.</li>
          </ol>
        </Sec>
      )}

      {kpi && (
        <Sec id="kpi-cum" title="KPI cụm công trình">
          <p>Mỗi cụm 1 phiếu: BCH tự đánh giá → BKS kiểm tra → BLĐ chốt; nhập tay hoặc nhập file Excel mẫu V8. Chi tiết cách nhập và cách tính điểm: <Link href="/kpi-cum/huong-dan">Hướng dẫn chấm KPI cụm</Link>.</p>
        </Sec>
      )}

      {bch && (
        <Sec id="kpi-bch" title="KPI cá nhân Ban chỉ huy công trường">
          <p>Áp dụng cho 33 chức danh BCH (mẫu B4) — <b>thay cho</b> phiếu tự đánh giá cá nhân thông thường của những người này.</p>
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><b>Người đánh giá cấp 1</b> (theo quy chế, ví dụ GĐĐH/CHT) mở <Link href="/kpi-bch">KPI cá nhân theo chức danh</Link> → phiếu “Đến lượt bạn”. Nhập cột <i>Thực tế</i> từng tiêu chí (số lần, tỷ lệ, Đạt/Không đạt hoặc N/A) kèm <i>Diễn giải</i>. Thiếu diễn giải: chỉ được 50% điểm; N/A không diễn giải: 0 điểm. Có thể <b>Nhập Excel</b> từ file mẫu B4.</li>
            <li>Chức danh có định mức theo số dự án (GĐĐH, ATLĐ…): nhập <b>Số dự án phụ trách</b> trước. Tiêu chí có dòng phụ (6a – QA/QC) phải điền để tính tiêu chí chính.</li>
            <li><b>Gửi BKS duyệt</b> khi đã nhập đủ. BKS chỉnh cột của mình (ghi căn cứ), đánh dấu <b>ĐKKC</b> nếu vi phạm (nhóm bị 0 điểm, tổng bị giới hạn 64/74), rồi <b>Duyệt</b> — điểm BKS là chính thức; hoặc <b>Trả lại</b> kèm lý do.</li>
            <li>Xét thi đua: lỗi KPI công trình → không xét; vi phạm ĐKKC → không xét; chỉ huy cụm mà cụm xếp loại “Cần cải thiện” → không xét; còn lại theo xếp loại. Cụm chưa chốt → “Chưa xét”.</li>
            <li><b>Xem lại sau khi duyệt</b>: người được đánh giá xem ở <Link href="/tu-danh-gia">Tự đánh giá</Link> (mục KPI cá nhân theo chức danh); người chấm và người xem báo cáo xem ở <Link href="/kpi-bch">KPI cá nhân theo chức danh</Link> hoặc <Link href="/bao-cao">Báo cáo</Link>. Nút <b>⬇ Xuất Excel phiếu</b> tải phiếu chi tiết theo mẫu B4 (cột cấp 1 + cột BKS, ô BKS sửa tô đỏ, kết luận, khối ký) để lưu hồ sơ.</li>
            {bks && <li><Link href="/kpi-bch/tong-hop">Bảng tổng hợp</Link>: xếp hạng trong từng chức danh, tách điểm khi bằng nhau, xuất Excel.</li>}
          </ol>
        </Sec>
      )}

      {(bks || board || has(Role.REPORT_VIEWER)) && (
        <Sec id="theo-doi" title="Theo dõi, đôn đốc, báo cáo">
          <ul className="list-disc space-y-1.5 pl-5">
            <li><Link href="/tong-quan">Tổng quan</Link>: tiến độ theo khối, xếp hạng phòng ban và cá nhân (điểm đã chốt).</li>
            {bks && <li><Link href="/bks">Màn hình tổng</Link>: số liệu toàn công ty theo Văn phòng / Công trình, theo khối, phân bố xếp loại.</li>}
            {bks && <li><Link href="/bks/don-doc">Đôn đốc</Link>: ai chưa nộp, ai đang giữ hồ sơ chờ duyệt/chốt và đã chờ bao lâu, phiếu KPI cụm chưa xong — <b>Xuất Excel</b> để gửi nhắc.</li>}
            <li><Link href="/bao-cao">Báo cáo</Link>: tra cứu, lọc (kể cả theo <b>Xếp loại</b>) và xuất kết quả theo phạm vi được cấp. Bảng <b>Phân loại kết quả</b> đếm số người mỗi xếp loại theo phòng ban hoặc cụm công trình — bấm vào số để ra danh sách, bấm tên để mở hồ sơ chi tiết.</li>
            <li><b>Phạm vi xem:</b> mỗi người chỉ thấy dữ liệu đơn vị mình (phòng ban, công trình / Ban chỉ huy theo phạm vi và tuyến duyệt). Xem toàn công ty (chỉ xem, không sửa): HĐQT, Quản trị, Ban Kiểm soát, vị trí đánh giá cao nhất và người được cấp <i>Xem báo cáo – toàn công ty</i> — cấu hình ở Quản trị → Phân quyền xem.</li>
          </ul>
        </Sec>
      )}

      {admin && (
        <Sec id="quan-tri" title="Quản trị: triển khai đợt xét">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><Link href="/quan-tri/to-chuc">Tổ chức</Link>: Khối/Ban, Phòng ban, Văn phòng/Khu vực, Cụm công trình, Chức vụ (kèm <b>cấp bậc</b> và <b>vai trò tự cấp</b> mặc định), Cấp bậc.</li>
            <li><Link href="/quan-tri/nhap-excel">Nhập Excel</Link>: khai danh sách CBNV lần đầu; các lần sau tải <b>Danh sách hiện có</b>, sửa rồi nhập lại — email là khóa, đã có thì cập nhật.</li>
            <li><Link href="/quan-tri/tai-khoan">Tài khoản</Link>: lọc <i>Chưa đăng nhập lần nào</i> → <b>Cấp mật khẩu tạm</b> hàng loạt, tải CSV giao từng người (chỉ hiện một lần).</li>
            <li><Link href="/quan-tri/tieu-chi">Hệ quy chiếu</Link>: soạn và phát hành bộ tiêu chí.</li>
            <li><Link href="/quan-tri/dot-xet">Đợt xét</Link>: 5 bước Thông tin → Đối tượng → Tiêu chí &amp; xếp loại (kèm KPI cụm, KPI cá nhân theo chức danh: gắn chức vụ ↔ chức danh, gợi ý phân công rồi sửa) → Tuyến duyệt → Kiểm tra &amp; mở đợt.</li>
            <li>Trong đợt (khung <b>Vận hành đợt</b> ở trang đợt xét): theo dõi ở <b>Đôn đốc</b>; hết hạn → <b>Đóng nộp</b> (các cấp vẫn duyệt/chốt); cần rà soát giữa chừng → <b>Tạm dừng</b> (mọi người chỉ xem, có thanh thông báo), xong bấm <b>Tiếp tục</b>; đến hạn mà còn hồ sơ chưa xong → <b>Chốt đợt</b> (quản trị chốt thay: đã gửi lấy điểm cấp gần nhất, chưa gửi ghi “Không nộp hồ sơ”, có lý do và nhật ký); mọi thứ đã chốt → <b>Công bố</b>.</li>
            <li>Mọi thao tác quan trọng được ghi tại <Link href="/quan-tri/nhat-ky">Nhật ký</Link>.</li>
          </ol>
        </Sec>
      )}
    </div>
  );
}

function Sec({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card scroll-mt-20 space-y-2 text-sm text-slate-700">
      <h2>{title}</h2>
      {children}
    </section>
  );
}
