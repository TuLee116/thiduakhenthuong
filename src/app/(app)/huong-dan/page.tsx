import { redirect } from "next/navigation";
import { fallbackHome, hasWork } from "@/server/services/account-scope";
import Link from "next/link";
import { Role } from "@prisma/client";
import { canAdmin, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { NOTICE } from "@/config/notice";
import { PASSWORD_MIN } from "@/lib/password";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { isRepresentative } from "@/server/services/proposals";

export const dynamic = "force-dynamic";

/** Hướng dẫn sử dụng — hiện phần theo vai trò người đang xem (quản trị thấy đủ) */
export default async function Page() {
  const a = await guard(requireActor());
  if (!(await hasWork(a))) redirect(await fallbackHome(a)); // chỉ bình chọn / chưa giao tính năng: không có Hướng dẫn
  const admin = canAdmin(a, "any");
  const rep = admin || (await isRepresentative(a));
  const l2 = admin || isLevel2(a), l3 = admin || isLevel3(a);
  const viewer = admin || a.isOwner || a.roles.has(Role.BOARD) || a.roles.has(Role.REPORT_VIEWER);
  const toc = [
    ["quy-trinh", "Quy trình đánh giá 3 cấp", true],
    ["bat-dau", "Đăng nhập, mật khẩu", true],
    ["cap-1", "Cấp 1 – Đại diện đơn vị", rep],
    ["cap-2", "Cấp 2 – Ban Kiểm soát", l2],
    ["cap-3", "Cấp 3 – Ban Lãnh đạo", l3],
    ["bao-cao", "Tổng quan & báo cáo", true],
    ["quan-tri", "Quản trị: triển khai đợt xét", admin],
  ].filter(([, , show]) => show) as [string, string, boolean][];

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <div>
        <h1 className="!mb-1">Hướng dẫn sử dụng</h1>
        <p className="muted text-sm">{admin ? "Bạn là quản trị nên thấy đủ mọi phần; người khác chỉ thấy phần đúng vai trò." : "Hiện các phần đúng với vai trò của bạn."} Cần hỗ trợ: liên hệ Ban Kiểm soát.</p>
      </div>
      <nav className="card flex flex-wrap gap-2 text-sm" aria-label="Mục lục">
        {toc.map(([id, t], i) => <a key={id} href={`#${id}`} className="btn btn-sm no-underline">{i + 1}. {t}</a>)}
      </nav>

      <Sec id="quy-trinh" title="Quy trình đánh giá 3 cấp">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li><b>Không có tự đánh giá.</b> CBNV chỉ là danh sách; người chấm được phân công chọn CBNV đề xuất khen thưởng, lập phiếu đề xuất và chấm KPI từng người.</li>
          <li><b>Công trình (cụm):</b> đại diện cụm chấm <b>KPI cụm</b> và đề xuất cá nhân, chấm theo <b>phiếu KPI của chức danh</b> người đó.</li>
          <li><b>Văn phòng (phòng ban):</b> đại diện Khối/Ban lập <b>phiếu tự luận tập thể</b> phòng ban và đề xuất cá nhân theo <b>phiếu tự luận cá nhân</b>.</li>
          <li><b>Cấp 2 – Ban Kiểm soát</b> rà soát, giữ nguyên hoặc điều chỉnh mọi khu vực, rồi gửi Lãnh đạo.</li>
          <li><b>Cấp 3 – Ban Lãnh đạo</b> xác nhận và chốt: kết quả chính thức bằng cấp 2.</li>
          <li><b>Phạm vi xem:</b> đại diện chỉ thấy đơn vị được giao. Ban Kiểm soát, Ban Lãnh đạo, HĐQT và người được cấp <i>Xem báo cáo</i> xem toàn bộ.</li>
        </ol>
      </Sec>

      <Sec id="bat-dau" title="Đăng nhập, mật khẩu">
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Chỉ <b>tài khoản đánh giá</b> đăng nhập được. <b>ID</b> là phần trước dấu @ của email công ty.</li>
          <li><b>Lần đầu:</b> nhập ID, để trống mật khẩu, rồi tự đặt mật khẩu (tối thiểu <b>{PASSWORD_MIN} ký tự</b>, có chữ thường, chữ hoa, số, ký tự đặc biệt).</li>
          <li>Quên mật khẩu: bấm <b>“Quên mật khẩu? Gửi yêu cầu cấp lại”</b> ở trang đăng nhập — Ban Kiểm soát đồng ý thì đăng nhập lại như lần đầu (chỉ nhập ID, tự đặt mật khẩu mới). Sai mật khẩu 5 lần sẽ bị tạm khóa 15 phút.</li>
          <li>Chuông 🔔 liệt kê việc đang chờ bạn.</li>
        </ol>
      </Sec>

      {rep && (
        <Sec id="cap-1" title="Cấp 1 – Đại diện đơn vị">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Vào <Link href="/kpi-bch">Cá nhân Công trình</Link> hoặc <Link href="/phieu-tu-luan">Cá nhân Khối Phòng/Ban</Link> → <b>Danh sách cá nhân được đề xuất khen thưởng</b> (BTH) của đơn vị:
              <ul className="mt-1 list-[circle] space-y-1 pl-5">
                <li>Tick chọn CBNV được đề xuất (chỉ người được chọn mới có phiếu và được thống kê).</li>
                <li>Chọn <b>Nội dung khen thưởng</b> và <b>Ưu tiên 1 / Ưu tiên 2</b>; điền <b>Phiếu đề xuất</b> (mục I–VI) và chấm <b>Phiếu KPI</b> (Công trình: KPI chức danh · Văn phòng: phiếu tự luận) — chuyển người ngay trong phiếu.</li>
                <li>Gửi phiếu KPI lên Cấp 2, rồi bấm <b>Gửi BKS</b> cho cả BTH. BKS / Lãnh đạo ghi chú (Đồng ý / Không đồng ý / Xem xét lại), có thể điều chỉnh ưu tiên kèm lý do hoặc trả lại.</li>
              </ul>
            </li>
            <li>Phiếu KPI chức danh: nhập <i>Thực tế</i> và <i>Diễn giải</i> từng tiêu chí <b>trực tiếp trên hệ thống</b>. Rê chuột (hoặc bấm) vào ô chấm để xem hướng dẫn cách nhập, cách tính điểm như ghi chú trong file Excel gốc. Thiếu diễn giải chỉ được 50% điểm. Nhập / xuất Excel phiếu chỉ dành cho quản trị.</li>
            <li><b>Kiêm nhiệm nhiều cụm:</b> đề xuất ở 1 cụm sẽ tạo phần phiếu cho từng cụm người đó làm việc; mỗi đại diện chấm phần cụm mình (đủ 3 cấp). <b>Điểm chung = Σ trọng số × điểm từng phần</b> (trọng số % theo thời gian làm việc; chưa có thì chia đều). Người được thêm kiêm nhiệm sau → đại diện cụm mới bấm đề xuất để bổ sung phần.</li>
            <li><Link href="/kpi-cum">KPI cụm</Link>: lập phiếu của cụm mình, nhập tay hoặc nhập Excel mẫu V8 (<Link href="/kpi-cum/huong-dan">cách tính điểm</Link>).</li>
            <li><Link href="/phieu-tu-luan">Phiếu tự luận</Link>: điền phiếu tập thể của phòng ban.</li>
            <li>Xong thì <b>Gửi Ban Kiểm soát</b>. Bị trả lại thì sửa và gửi lại.</li>
          </ol>
        </Sec>
      )}

      {l2 && (
        <Sec id="cap-2" title="Cấp 2 – Ban Kiểm soát">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Mở phiếu đang chờ trong <b>Việc của tôi</b> (KPI cụm, KPI cá nhân theo chức danh, phiếu tự luận) của <b>mọi khu vực</b>.</li>
            <li>Điểm cấp 1 được mang sẵn sang cột cấp 2. Giữ nguyên hoặc điều chỉnh (ghi căn cứ). Đánh dấu <b>ĐKKC</b> nếu có vi phạm.</li>
            <li><b>Gửi Lãnh đạo duyệt</b>, hoặc <b>Trả lại cấp 1</b> kèm lý do.</li>
          </ol>
        </Sec>
      )}

      {l3 && (
        <Sec id="cap-3" title="Cấp 3 – Ban Lãnh đạo">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li>Mở phiếu chờ xác nhận trong <b>Việc của tôi</b>.</li>
            <li>Cột Lãnh đạo nhận sẵn số của BKS; chỉ sửa ô có căn cứ (ghi căn cứ), ô sửa hiện chữ đỏ.</li>
            <li>Bấm <b>Duyệt & chốt</b>: điểm cột Lãnh đạo là kết quả chính thức. Hoặc <b>Trả lại Ban Kiểm soát</b> kèm lý do.</li>
          </ol>
        </Sec>
      )}

      <Sec id="bao-cao" title="Tổng quan & kết quả đánh giá">
        <ul className="list-disc space-y-1.5 pl-5">
          <li><Link href="/tong-quan">Tổng quan</Link>: 5 box giải (bấm vào để xem kết quả đánh giá của giải) và bảng tiêu chí chấm của từng giải.</li>
          <li><Link href="/bao-cao">Kết quả đánh giá</Link>: 4 giải — 1. Giải Tập thể Công trình · 2. Giải Tập thể Khối Phòng/Ban · 3. Giải Cá nhân Công trình · 4. Giải Cá nhân Khối Phòng/Ban. Mỗi mục có tóm tắt (số liệu, biểu đồ) và bảng kết quả chi tiết: điểm các tiêu chí chính, tổng điểm, xếp loại, xếp hạng; lọc theo trạng thái và tên; <b>Xuất Excel</b> (quản trị).</li>
          <li>{viewer ? "Bạn xem được toàn bộ các khu vực." : "Đại diện chỉ thấy số liệu đơn vị được giao. Thứ hạng vẫn tính trên toàn công ty."}</li>
        </ul>
      </Sec>

      {admin && (
        <Sec id="quan-tri" title="Quản trị: triển khai đợt xét">
          <ol className="list-decimal space-y-1.5 pl-5">
            <li><Link href="/quan-tri/to-chuc">Tổ chức</Link>: Khối/Ban, phòng ban, cụm công trình và danh sách công trình, chức vụ. <b>Chọn đại diện</b> cho từng cụm và Khối/Ban.</li>
            <li><Link href="/quan-tri/nhap-excel">Nhập dữ liệu đánh giá</Link>: ① danh sách được đánh giá (CBNV, không đăng nhập) · ② danh sách người đánh giá (phân công chấm, kiêm nhiệm 2–3 người). Cột <i>Công trình kiêm nhiệm</i> ghi <code>Mã CT:%</code> (vd <code>KV1.1-14:60; KV2.3-05:40</code>, có thể khác cụm); <b>trọng số cung cấp sau</b> được: nhập lại hoặc nút “Công trình / kiêm nhiệm” ở Tài khoản.</li>
            <li><Link href="/quan-tri/tai-khoan">Tài khoản</Link>: cấp vai trò Cấp 1 (đại diện), Cấp 2 (Ban Kiểm soát), Cấp 3 (Ban Lãnh đạo), Xem báo cáo, HĐQT. Có thể xoá nhiều tài khoản cùng lúc.</li>
            <li><Link href="/quan-tri/tieu-chi">Hệ quy chiếu</Link>: 33 bộ KPI theo chức danh (gắn chức vụ), mẫu phiếu tự luận, mẫu KPI cụm.</li>
            <li><Link href="/quan-tri/dot-xet">Đợt xét</Link>: Thông tin, rồi Nội dung (mẫu KPI chức danh, KPI cụm, phiếu tự luận), rồi Kiểm tra &amp; mở đợt.</li>
            <li>Vận hành: <b>Đóng nộp</b>, <b>Tạm dừng</b>/<b>Tiếp tục</b>, <b>Chốt đợt</b> (quản trị chốt thay, có lý do), rồi <b>Công bố</b>. Mọi thao tác được ghi tại <Link href="/quan-tri/nhat-ky">Nhật ký</Link>.</li>
          </ol>
        </Sec>
      )}
      <Sec id="gioi-thieu" title="Giới thiệu hệ thống">
        <p>Hệ thống Thi đua – Khen thưởng do <b>Ban Kiểm soát</b> xây dựng, phát triển và quản trị, phục vụ công tác đánh giá toàn Công ty.</p>
        <p>Chủ sở hữu: <b>Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân</b>.</p>
        <p className="font-semibold">{NOTICE.internal}</p>
      </Sec>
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
