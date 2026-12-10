import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { requireActor } from "@/lib/auth";
import { Denied } from "@/components/denied";
import { guard } from "@/lib/page";
import { queue } from "@/server/services/evaluations";
import { QueueTable, Tabs } from "@/components/ui";
import { canSeeOverview, homeFor } from "@/server/services/access";

export default async function Page({ searchParams }: { searchParams: Promise<{ tat_ca?: string }> }) {
  const a = await guard(requireActor());
  // Quy trình mới: luồng hồ sơ cũ chỉ dành cho BKS / HĐQT; người khác về đúng phần việc
  if (!(await canSeeOverview(a))) redirect(await homeFor(a));
  if (!a.roles.has(Role.FINALIZER)) return <Denied>{<>Mục <b>Hồ sơ chờ chốt</b> dành cho người được giao chốt kết quả. Liên hệ quản trị nếu bạn cần quyền này.</>}</Denied>;
  const all = (await searchParams).tat_ca === "1";
  const rows = await queue(a, "final", { all });
  return (
    <>
      <h1>Hồ sơ chờ chốt</h1>
      <Tabs active={all ? "all" : "pending"} items={[{ key: "pending", label: "Đang chờ tôi", href: "?" }, { key: "all", label: "Tất cả trong tuyến của tôi", href: "?tat_ca=1" }]} />
      <QueueTable rows={rows} empty="Không có hồ sơ/phiếu nào đang chờ bạn chốt." />
    </>
  );
}
