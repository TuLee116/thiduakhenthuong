import { Role } from "@prisma/client";
import { assertRole, requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { queue } from "@/server/services/evaluations";
import { QueueTable, Tabs } from "@/components/ui";

export default async function Page({ searchParams }: { searchParams: Promise<{ tat_ca?: string }> }) {
  const a = await guard(requireActor());
  assertRole(a, Role.MANAGER);
  const all = (await searchParams).tat_ca === "1";
  const rows = await queue(a, "review", { all });
  return (
    <>
      <h1>Đánh giá nhân sự</h1>
      <Tabs active={all ? "all" : "pending"} items={[{ key: "pending", label: "Đang chờ tôi", href: "?" }, { key: "all", label: "Tất cả trong tuyến của tôi", href: "?tat_ca=1" }]} />
      <QueueTable rows={rows} empty="Không có hồ sơ nào đang chờ bạn duyệt." />
    </>
  );
}
