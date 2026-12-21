import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getActor } from "@/lib/auth";
import { getUiSettings } from "@/server/services/ui-settings";
import { welcomeTargets } from "@/config/welcome";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getUiSettings()).welcome.pageTitle };
}

/** Bỏ trang Welcome: vào link → hiệu ứng The Signature (ở trang đăng nhập) → màn hình đăng nhập; đã đăng nhập → Tổng quan */
export default async function Home() {
  const a = await getActor();
  if (a && !a.mustChangePassword) redirect(welcomeTargets.overview);
  redirect(a ? "/doi-mat-khau" : "/dang-nhap");
}
