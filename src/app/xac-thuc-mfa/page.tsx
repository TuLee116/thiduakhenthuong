import { Credit } from "@/components/credit";
import { AuthTopbar } from "@/components/auth-topbar";
import { redirect } from "next/navigation";
import { Role } from "@prisma/client";
import { getActor } from "@/lib/auth";
import MfaForm from "./form";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const next = sp.next && sp.next.startsWith("/") && !sp.next.startsWith("//") ? sp.next : "/quan-tri";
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
          <p className="auth-sub">Tài khoản quản trị: nhập mã 6 số từ ứng dụng xác thực (Google Authenticator, Microsoft Authenticator…) hoặc 1 mã dự phòng.</p>
        </div>
        <MfaForm enabled={a.mfaEnabled} verified={a.mfaVerified} next={next} backupLeft={(await prisma.user.findUnique({ where: { id: a.id }, select: { mfaBackupHashes: true } }))?.mfaBackupHashes.length ?? 0} />
      </div>
      <p className="auth-credit"><Credit internal /></p>
    </main>
  );
}
