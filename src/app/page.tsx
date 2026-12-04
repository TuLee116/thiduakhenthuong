import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { homeFor } from "@/lib/home";
import { getActor } from "@/lib/auth";
import { env } from "@/lib/env";
import { welcomeLogos } from "@/lib/welcome-logos";
import { welcomePhoto } from "@/lib/welcome-photo";
import { companySite } from "@/lib/company-site";
import { LogoutButton } from "@/components/client";
import { WelcomeView } from "@/components/welcome-view";
import { resolveWelcomeTheme } from "@/config/welcome-themes";
import { getUiSettings } from "@/server/services/ui-settings";
import { welcomeCopy as fixed, welcomeTargets } from "@/config/welcome";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getUiSettings()).welcome.pageTitle };
}

/** Welcome public: nội dung + bố cục do quản trị chỉnh tại Quản trị → Giao diện, hỗ trợ xem thử 10 mẫu (?mau=) */
export default async function Welcome({ searchParams }: { searchParams: Promise<{ mau?: string }> }) {
  const [{ mau }, a, ui, site] = await Promise.all([searchParams, getActor(), getUiSettings(), companySite()]);
  // HĐQT đã đăng nhập: bỏ màn chọn khối, vào thẳng Tổng quan (trừ khi đang xem mẫu ?mau=)
  const home = a && !a.mustChangePassword && !mau ? homeFor(a.roles) : null;
  if (home) redirect(home);
  const logos = welcomeLogos();
  const theme = resolveWelcomeTheme(mau);
  return (
    <>
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA</div>
      )}
      <WelcomeView
        ui={ui}
        logos={logos}
        photo={welcomePhoto()}
        site={site}
        themeId={theme.id}
        useThemeLayout={Boolean(mau)}
        footerExtra={<Link href={`/mau-giao-dien?mau=${theme.id}`}>Xem 10 mẫu giao diện đề xuất</Link>}
        session={a ? (
          <div className="tw-session">
            <span className="tw-greet">{fixed.greeting}, <b>{a.fullName}</b></span>
            <Link href={welcomeTargets.overview} className="tw-login">{fixed.overview}</Link>
            <LogoutButton />
          </div>
        ) : undefined}
      />
    </>
  );
}
