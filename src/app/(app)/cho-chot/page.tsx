import { Role } from "@prisma/client";
import { assertRole, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { queue } from "@/server/services/evaluations";
import { QueueTable, Tabs } from "@/components/ui";

export default async function Page({ searchParams }: { searchParams: Promise<{ tat_ca?: string }> }) {
  const a = await guard(requireActor());
  assertRole(a, Role.FINALIZER);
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
