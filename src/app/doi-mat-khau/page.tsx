import { Credit } from "@/components/credit";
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
      <div className="auth-card space-y-3">
        <h1>Đổi mật khẩu</h1>
        {a.mustChangePassword && <div className="warn">Bạn đang dùng mật khẩu tạm. Vui lòng đổi mật khẩu trước khi sử dụng hệ thống.</div>}
        <p className="muted">{a.fullName} ({a.email ? loginId(a.email) : a.code})</p>
        <ChangePasswordForm forced={a.mustChangePassword} nextUrl={nextUrl} />
      </div>
      <p className="auth-credit"><Credit /></p>
    </main>
  );
}
