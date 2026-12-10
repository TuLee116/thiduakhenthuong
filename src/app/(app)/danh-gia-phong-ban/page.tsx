import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { requireActor } from "@/lib/auth";
import { Denied } from "@/components/denied";
import { guard } from "@/lib/page";
import { queue } from "@/server/services/evaluations";
import { QueueTable } from "@/components/ui";
import { canSeeOverview, homeFor } from "@/server/services/access";

export default async function Page() {
  const a = await guard(requireActor());
  // Quy trình mới: luồng hồ sơ cũ chỉ dành cho BKS / HĐQT; người khác về đúng phần việc
  if (!(await canSeeOverview(a))) redirect(await homeFor(a));
  if (!a.roles.has(Role.FUNCTIONAL_BOARD)) return <Denied>{<>Mục <b>Đánh giá phòng ban</b> dành cho BĐH chức năng được phân công. Liên hệ quản trị nếu bạn cần quyền này.</>}</Denied>;
  const rows = await queue(a, "dept", { all: true });
  return (
    <>
      <h1>Đánh giá phòng ban</h1>
      <p className="muted">Phiếu đánh giá tập thể theo đợt và phòng ban thuộc phạm vi chức năng được phân công. Sau khi gửi, phiếu chuyển người có thẩm quyền chốt.</p>
      <QueueTable rows={rows} empty="Bạn chưa được phân công chấm phiếu phòng ban nào." />
    </>
  );
}
