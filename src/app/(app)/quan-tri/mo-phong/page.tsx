import { requireAdmin } from "@/lib/auth";
import { adminPage } from "@/lib/page";
import { env } from "@/lib/env";
import { simStatus } from "@/server/services/simulation";
import SimulationPanel from "./panel";

export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await adminPage(requireAdmin("owner"));
  if (!a) return null;
  const st = await simStatus();
  return (
    <div className="space-y-4">
      <div>
        <h1 className="!mb-1">Mô phỏng đợt xét</h1>
        <p className="muted text-sm">Chạy thử trọn 1 đợt xét trên chính hệ thống này với dữ liệu mẫu, để xem kết quả hiển thị và dữ liệu liên kết thế nào. Chỉ chủ hệ thống.</p>
      </div>
      <div className="card space-y-1.5 text-sm text-slate-700">
        <b>Dữ liệu mô phỏng được cách ly hoàn toàn:</b>
        <ul className="list-disc space-y-1 pl-5">
          <li>Khối, phòng, văn phòng, cụm, chức vụ, mẫu phiếu tự luận có tiền tố <b>[MP]</b>, mã <code>MP-…</code>; tài khoản email <code>mp.&lt;mã&gt;@{env.companyDomain}</code> — không trùng người thật. Dùng đúng danh mục <b>cấp bậc thật</b>.</li>
          <li>Người dùng thật <b>không thấy</b> đợt mô phỏng; tài khoản mô phỏng <b>chỉ thấy</b> đợt mô phỏng. Đợt xét thật không lấy người/phòng mô phỏng. Quản trị thấy cả hai.</li>
          <li>Chạy bằng chính các chức năng thật theo quy trình 3 cấp: đại diện cụm lập KPI cụm và đề xuất & chấm KPI cá nhân theo chức danh; đại diện Khối/Ban lập phiếu tự luận tập thể và cá nhân → Ban Kiểm soát rà soát (trả lại một phần, điều chỉnh vài ô) → Ban Lãnh đạo xác nhận & chốt; bình chọn; đóng &amp; công bố.</li>
          <li><b>Xóa dữ liệu mô phỏng</b> dọn sạch mọi bản ghi mô phỏng; dữ liệu thật không bị ảnh hưởng. Nhật ký vẫn giữ dấu vết thao tác.</li>
        </ul>
      </div>
      <SimulationPanel initial={JSON.parse(JSON.stringify(st))} domain={env.companyDomain} />
    </div>
  );
}
