import { Credit } from "@/components/credit";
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
      <div className="auth-card space-y-3">
        <h1>Xác thực hai lớp (MFA)</h1>
        <p className="muted">Chức năng quản trị yêu cầu mã từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…).</p>
        <MfaForm enabled={a.mfaEnabled} verified={a.mfaVerified} />
      </div>
      <p className="auth-credit"><Credit /></p>
    </main>
  );
}
