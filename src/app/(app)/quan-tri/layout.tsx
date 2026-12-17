import Link from "next/link";
import { headers } from "next/headers";
import { requireActor, requireAdmin } from "@/lib/auth";
import { canEditKpi } from "@/server/services/kpi-access";
import { AppError } from "@/lib/errors";
import { guard } from "@/lib/page";

/** Mỗi trang Quản trị kiểm tra quyền theo mục (đường dẫn) — chủ hệ thống mở tất cả */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  try {
    await requireAdmin();
  } catch (e) {
    // Ban Kiểm soát (Cấp 2) không phải quản trị: vẫn mở được trang mẫu KPI (sửa nội dung, định mức, trọng số; đặt mặc định)
    const path = (await headers()).get("x-tdkt-path") ?? "";
    if (e instanceof AppError && e.code === "FORBIDDEN" && /^\/quan-tri\/tieu-chi\/(mau-kpi|kpi-bch)(\/|$)/.test(path) && canEditKpi(await requireActor()))
      return <div className="space-y-4">{children}</div>;
    if (e instanceof AppError && e.code === "FORBIDDEN")
      return (
        <div className="mx-auto max-w-xl py-6 sm:py-12">
          <div className="card space-y-4 border-amber-200 p-6 text-center sm:p-8" role="alert">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl text-amber-700" aria-hidden>!</div>
            <h1>Chưa được cấp quyền</h1>
            <p className="text-slate-600">Bạn chưa được cấp quyền mở mục quản trị này. Liên hệ <b>chủ hệ thống</b> (Ban Kiểm soát) nếu cần.</p>
            <div className="flex justify-center gap-2"><Link href="/tong-quan" className="btn btn-primary">← Về Tổng quan</Link></div>
          </div>
        </div>
      );
    await guard(Promise.reject(e)); // hết phiên / cần MFA → chuyển trang như cũ
  }
  return <div className="space-y-4">{children}</div>;
}
