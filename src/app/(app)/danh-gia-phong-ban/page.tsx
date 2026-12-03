import { Role } from "@prisma/client";
import { assertRole, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { queue } from "@/server/services/evaluations";
import { QueueTable } from "@/components/ui";

export default async function Page() {
  const a = await guard(requireActor());
  assertRole(a, Role.FUNCTIONAL_BOARD);
  const rows = await queue(a, "dept", { all: true });
  return (
    <>
      <h1>Đánh giá phòng ban</h1>
      <p className="muted">Phiếu đánh giá tập thể theo đợt và phòng ban thuộc phạm vi chức năng được phân công. Sau khi gửi, phiếu chuyển người có thẩm quyền chốt.</p>
      <QueueTable rows={rows} empty="Bạn chưa được phân công chấm phiếu phòng ban nào." />
    </>
  );
}
