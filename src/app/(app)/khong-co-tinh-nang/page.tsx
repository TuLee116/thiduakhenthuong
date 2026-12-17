import { redirect } from "next/navigation";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { hasWork } from "@/server/services/account-scope";
import { myVotes } from "@/server/services/votes";

export const dynamic = "force-dynamic";

/** Tài khoản chưa được giao tính năng nào */
export default async function Page() {
  const a = await guard(requireActor());
  if (await hasWork(a)) redirect("/tong-quan");
  if ((await myVotes(a)).length) redirect("/binh-chon");
  return (
    <div className="crit-card mx-auto max-w-xl text-center">
      <h1 className="crit-title">Tài khoản chưa được giao tính năng</h1>
      <p className="mt-2 text-sm text-[var(--shell-muted)]">Hiện chưa có việc nào dành cho bạn trên hệ thống. Khi có đợt bình chọn hoặc được phân công, mục tương ứng sẽ tự hiện.</p>
    </div>
  );
}
