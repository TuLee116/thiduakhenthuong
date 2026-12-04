import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { getActor } from "@/lib/auth";
import MfaForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page() {
  const a = await getActor();
  if (!a) redirect("/dang-nhap");
  if (a.mustChangePassword) redirect("/doi-mat-khau");
  if (!a.roles.has(Role.ADMIN)) redirect("/tong-quan");
  return (
    <main className="auth-bg">
      <AuthTopbar homeHref="/tong-quan" homeLabel="Tổng quan" />
      <div className="auth-card space-y-4">
        <div className="space-y-1">
          <h1>Xác thực hai lớp (MFA)</h1>
          <p className="auth-sub">Chức năng quản trị yêu cầu mã từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…).</p>
        </div>
        <MfaForm enabled={a.mfaEnabled} verified={a.mfaVerified} />
      </div>
      <p className="auth-credit"><Credit /></p>
    </main>
  );
}
