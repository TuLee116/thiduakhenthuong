import { loginId } from "@/lib/email";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import ChangePasswordForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="card w-full max-w-sm space-y-3">
        <h1>Đổi mật khẩu</h1>
        {a.mustChangePassword && <div className="warn">Bạn đang dùng mật khẩu tạm. Vui lòng đổi mật khẩu trước khi sử dụng hệ thống.</div>}
        <p className="muted">{a.fullName} ({a.email ? loginId(a.email) : a.code})</p>
        <ChangePasswordForm forced={a.mustChangePassword} />
      </div>
    </main>
  );
}
