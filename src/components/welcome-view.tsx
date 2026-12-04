import Link from "next/link";
import type { UiSettings } from "@/server/services/ui-settings";
import { welcomeTargets } from "@/config/welcome";
import { ThemeSwitch } from "@/components/theme-switch";

export type WelcomeLogo = { key: "primary" | "secondary"; src: string; width: number; height: number; alt: string };

/**
 * Giao diện Welcome dùng chung cho trang thật ("/") và khung xem trước trong Quản trị → Giao diện.
 * Nội dung + bố cục lấy từ cấu hình; đích điều hướng cố định theo route hiện hữu.
 */
export function WelcomeView({
  ui, logos, session, preview = false,
}: {
  ui: UiSettings;
  logos: WelcomeLogo[];
  session?: React.ReactNode; // vùng tài khoản khi đã đăng nhập (trang thật)
  preview?: boolean;
}) {
  const w = ui.welcome, L = ui.layout;
  const shown = logos.filter((l) => (l.key === "primary" ? L.showLogoTmn : L.showLogo15));
  const choices = [
    { key: "office", href: welcomeTargets.office, label: w.office, desc: w.officeDesc },
    { key: "site", href: welcomeTargets.site, label: w.site, desc: w.siteDesc },
  ];
  if (L.order === "site-first") choices.reverse();
  const cls = [
    "tmn-welcome",
    `tmn-welcome--h-${L.headingSize}`,
    `tmn-welcome--${L.align}`,
    L.choices === "column" ? "tmn-welcome--stack" : "",
    L.headingUppercase ? "tmn-welcome--upper" : "",
    preview ? "tmn-welcome--preview" : "",
  ].join(" ");
  const Hero = (
    <>
      <h1>{w.heading}</h1>
      {w.intro && <p>{w.intro}</p>}
      <div className="tmn-welcome__choices">
        {choices.map((c) => (
          <Link key={c.key} href={c.href} className="tmn-welcome__choice" tabIndex={preview ? -1 : undefined}>
            <span className="tmn-welcome__choice-text">
              <span className="tmn-welcome__choice-label">{c.label}</span>
              {c.desc && <span className="tmn-welcome__choice-desc">{c.desc}</span>}
            </span>
            <span className="tmn-welcome__choice-arrow" aria-hidden="true">→</span>
          </Link>
        ))}
      </div>
    </>
  );
  return (
    <div className={cls}>
      <header className="tmn-welcome__header">
        <div className="tmn-welcome__brand">
          {shown.map((l) => (
            <span key={l.key} className="tmn-welcome__logo" style={{ aspectRatio: `${l.width} / ${l.height}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={l.src} width={l.width} height={l.height} alt={l.alt} />
            </span>
          ))}
          <span className="tmn-welcome__brand-name">{w.brand}</span>
        </div>
        <div className="tmn-welcome__actions">
          <ThemeSwitch compact inert={preview} />
          {session ?? <Link href={welcomeTargets.login} className="tmn-welcome__login" tabIndex={preview ? -1 : undefined}>{w.login}</Link>}
        </div>
      </header>
      <main className="tmn-welcome__main">
        {L.glassPanel ? <div className="tmn-welcome__panel">{Hero}</div> : Hero}
      </main>
      {(ui.credit.line1 || ui.credit.line2) && (
        <footer className="tmn-welcome__footer">
          {ui.credit.line1 && <span className="block">{ui.credit.line1}</span>}
          {ui.credit.line2 && <span className="block">{ui.credit.line2}</span>}
        </footer>
      )}
    </div>
  );
}
