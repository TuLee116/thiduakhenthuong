import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { Denied } from "@/components/denied";
import { canPurgeNominations, purgeRows } from "@/server/services/nominations";
import { PurgeList } from "./list";

export const dynamic = "force-dynamic";

/** Mọi đề xuất cá nhân (Công trình + Phòng/Ban + Giải khác) ở 1 chỗ — tìm, xoá từng người hoặc nhiều người */
export default async function Page() {
  const a = await guard(requireActor());
  if (!canPurgeNominations(a)) return <Denied>Xoá đề xuất dành cho Ban Kiểm soát và quản trị đợt.</Denied>;
  return (
    <div className="space-y-4">
      <div><h1>Xoá đề xuất cá nhân</h1><p className="muted">Mọi người đang được đề xuất: Công trình, Phòng/Ban, Giải khác. Bấm <b>Xoá</b> ở từng dòng, hoặc tích nhiều người rồi xoá một lần.</p></div>
      <PurgeList rows={await purgeRows(a)} />
    </div>
  );
}
