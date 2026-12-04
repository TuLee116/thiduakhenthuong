import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { homeFor } from "@/lib/home";
import { getActor } from "@/lib/auth";
import { env } from "@/lib/env";
import { welcomeLogos } from "@/lib/welcome-logos";
import { LogoutButton } from "@/components/client";
import { WelcomeView } from "@/components/welcome-view";
import { getUiSettings } from "@/server/services/ui-settings";
import { welcomeCopy as fixed, welcomeTargets } from "@/config/welcome";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getUiSettings()).welcome.pageTitle };
}

/** Welcome public: nội dung + bố cục do quản trị chỉnh tại Quản trị → Giao diện */
export default async function Welcome() {
  const [a, ui] = await Promise.all([getActor(), getUiSettings()]);
  // HĐQT đã đăng nhập: bỏ màn chọn khối, vào thẳng Tổng quan
  const home = a && !a.mustChangePassword ? homeFor(a.roles) : null;
  if (home) redirect(home);
  const logos = welcomeLogos();
  return (
    <>
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA</div>
      )}
      <WelcomeView
        ui={ui}
        logos={logos}
        session={a ? (
          <div className="tmn-welcome__session">
            <span className="tmn-welcome__greet">{fixed.greeting}, <b>{a.fullName}</b></span>
            <Link href={welcomeTargets.overview} className="tmn-welcome__login">{fixed.overview}</Link>
            <LogoutButton />
          </div>
        ) : undefined}
      />
    </>
  );
}
