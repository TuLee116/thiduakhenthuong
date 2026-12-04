import type { Metadata } from "next";
import Link from "next/link";
import { getActor } from "@/lib/auth";
import { env } from "@/lib/env";
import { themeAsset } from "@/lib/theme";
import { LogoutButton } from "@/components/client";
import { welcomeCopy as copy, welcomeLogos, welcomeTargets as to } from "@/config/welcome";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: copy.pageTitle };

/** Welcome public: chọn nhánh Văn phòng / Công trình. Chỉ giao diện — điều hướng tới route hiện hữu. */
export default async function Welcome() {
  const a = await getActor();
  const logos = welcomeLogos.map((l) => ({ key: l.key, asset: themeAsset(l.file) }));
  const choices = [
    { key: "office", href: to.office, label: copy.office, desc: copy.officeDesc },
    { key: "site", href: to.site, label: copy.site, desc: copy.siteDesc },
  ] as const;

  return (
    <div className="tmn-welcome">
      {env.appEnv !== "production" && (
        <div className="bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950">MÔI TRƯỜNG {env.appEnv.toUpperCase()} – DỮ LIỆU MINH HỌA</div>
      )}
      <header className="tmn-welcome__header">
        <div className="tmn-welcome__brand">
          {logos.map(({ key, asset }) =>
            asset ? (
              <span key={key} className="tmn-welcome__logo" style={{ aspectRatio: `${asset.width} / ${asset.height}` }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={asset.src} width={asset.width} height={asset.height} alt={copy.logoAlt[key]} />
              </span>
            ) : null,
          )}
          <span className="tmn-welcome__brand-name">{copy.brand}</span>
        </div>
        {a ? (
          <div className="tmn-welcome__session">
            <span className="tmn-welcome__greet">{copy.greeting}, <b>{a.fullName}</b></span>
            <Link href={to.overview} className="tmn-welcome__login">{copy.overview}</Link>
            <LogoutButton />
          </div>
        ) : (
          <Link href={to.login} className="tmn-welcome__login">{copy.login}</Link>
        )}
      </header>

      <main className="tmn-welcome__main">
        <div className="tmn-welcome__panel">
        <h1>{copy.heading}</h1>
        <p>{copy.intro}</p>
        <div className="tmn-welcome__choices">
          {choices.map((c) => (
            <Link key={c.key} href={c.href} className="tmn-welcome__choice">
              <span className="tmn-welcome__choice-text">
                <span className="tmn-welcome__choice-label">{c.label}</span>
                <span className="tmn-welcome__choice-desc">{c.desc}</span>
              </span>
              <span className="tmn-welcome__choice-arrow" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
        </div>
      </main>

      <footer className="tmn-welcome__footer">{copy.creditLines.map((l) => <span key={l} className="block">{l}</span>)}</footer>
    </div>
  );
}
