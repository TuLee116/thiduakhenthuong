import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { safeNext } from "@/lib/next-path";
import { loginId } from "@/lib/email";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import ChangePasswordForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const a = await getActor();
  const nextUrl = safeNext((await searchParams).next);
  if (!a) redirect("/dang-nhap");
  return (
    <main className="auth-bg">
      <AuthTopbar homeHref={a.mustChangePassword ? "/" : nextUrl} homeLabel={a.mustChangePassword ? "Trang chủ" : "Quay lại"} />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>{a.mustChangePassword ? "Đặt mật khẩu" : "Đổi mật khẩu"}</h1>
          <p className="auth-sub">{a.fullName}{a.email ? ` (${loginId(a.email)})` : ""}</p>
        </div>
        {a.mustChangePassword && <div className="warn">Vui lòng đặt mật khẩu của bạn trước khi sử dụng hệ thống.</div>}
        <ChangePasswordForm forced={a.mustChangePassword} nextUrl={nextUrl} />
      </div>
      <p className="auth-credit"><Credit internal /></p>
    </main>
  );
}
