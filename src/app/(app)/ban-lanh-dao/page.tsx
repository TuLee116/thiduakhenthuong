import { redirect } from "next/navigation";
import { guard } from "@/lib/page";
import { requireActor } from "@/lib/auth";
import { canManageLeaders, listLeaders } from "@/server/services/leaders";
import LeaderManager from "./manager";

export const dynamic = "force-dynamic";

/** Chủ tịch HĐQT / quản trị: danh sách Ban Lãnh đạo (vai trò Cấp 3 — xác nhận & chốt kết quả) */
export default async function Page() {
  const a = await guard(requireActor());
  if (!canManageLeaders(a)) redirect("/");
  const rows = await listLeaders(a);
  return (
    <>
      <h1>Ban Lãnh đạo (Cấp 3)</h1>
      <p className="muted text-sm">Người trong danh sách xác nhận & chốt mọi phiếu ở <b>Cấp 3</b> (kết quả = cấp 2 của Ban Kiểm soát). Do Chủ tịch HĐQT hoặc quản trị gán.</p>
      <LeaderManager rows={rows.map((u) => ({ id: u.id, name: u.fullName, sub: `${u.email ? `${u.email.split("@")[0]} · ` : ""}${u.titleText || u.position.name}` }))} />
    </>
  );
}
