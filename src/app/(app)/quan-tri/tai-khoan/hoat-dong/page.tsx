import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { adminPage } from "@/lib/page";
import { accountActivity } from "@/server/services/activity";
import { ActivityList } from "./list";

export const dynamic = "force-dynamic";

/** Tình trạng tài khoản: ai đang online, ai đã / chưa kích hoạt → đăng xuất, reset */
export default async function Page() {
  const a = await adminPage(requireAdmin());
  if (!a) return null;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="!mb-0">Tình trạng tài khoản</h1><Link href="/quan-tri/tai-khoan" className="btn no-underline">← Tài khoản</Link></div>
      <ActivityList rows={await accountActivity(a)} now={new Date().toISOString()} />
    </div>
  );
}
