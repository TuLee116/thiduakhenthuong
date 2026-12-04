import Link from "next/link";
import type { UiSettings } from "@/server/services/ui-settings";
import { welcomeCopy, welcomeTargets } from "@/config/welcome";
import { resolveWelcomeTheme, type WelcomeThemeId } from "@/config/welcome-themes";
import { ThemeSwitch } from "@/components/theme-switch";
import { WelcomePhoto } from "@/components/welcome-photo";

export type WelcomeLogo = { key: "primary" | "secondary"; src: string; width: number; height: number; alt: string };

const ICON = {
  office: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1m-5 6v-3h4v3" /></>,
  site: <path d="M3 21h18M6 21V4h3v17M3 8h18l-4-4H6M17 8v7m-2 0h4M12 21v-4h8v4" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  login: <path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12m-4-4 4 4-4 4" />,
  external: <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />,
};
const Svg = ({ d, size = 22, className }: { d: React.ReactNode; size?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>{d}</svg>
);

/** Khung ảnh kiến trúc: có website công ty → toàn khung là liên kết mở tab mới tinh gọn, không nhúng iframe thô */
function VisualBox({ site, tab, children }: { site: { url: string; label: string } | null; tab?: number; children: React.ReactNode }) {
  if (!site) return <div className="tw-visual">{children}</div>;
  return (
    <a
      className="tw-visual tw-visual--link"
      href={site.url}
      target="_blank"
      rel="noopener noreferrer"
      tabIndex={tab}
      aria-label={`Mở website công ty ${site.label} (tab mới)`}
    >
      {children}
    </a>
  );
}

/** "Thi đua & Khen thưởng." → dòng 1 "Thi đua &", dòng 2 (màu nhấn) "Khen thưởng." */
function splitHeading(h: string): [string, string | null] {
  const amp = h.match(/^(.+?\s&)\s+(.+)$/);
  if (amp) return [amp[1], amp[2]];
  const dash = h.match(/^(.+?)\s+[–-]\s+(.+)$/);
  if (dash) return [dash[1], dash[2]];
  return [h, null];
}
/** "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân" → tên nổi bật "Tân Minh Nhân" + dòng nhỏ phía trên */
function splitBrand(b: string): [string, string | null] {
  const m = b.match(/^(.*\S)\s+(Tân Minh Nhân)$/i);
  return m ? [m[2], m[1]] : [b, null];
}

/**
 * Welcome dùng chung cho trang thật ("/"), 10 mẫu giao diện ("/mau-giao-dien") và xem trước (Quản trị → Giao diện).
 * Bố cục chia đôi cân đối: nội dung + chọn khối làm việc bên trái, khung ảnh kiến trúc bên phải.
 */
export function WelcomeView({
  ui, logos, session, photo, site = null, preview = false, themeId, useThemeLayout = false, footerExtra,
}: {
  ui: UiSettings;
  logos: WelcomeLogo[];
  session?: React.ReactNode;
  photo: { light: string | null; dark: string | null; position: string };
  site?: { url: string; label: string; embed?: boolean } | null;
  preview?: boolean;
  themeId?: WelcomeThemeId;
  useThemeLayout?: boolean;
  footerExtra?: React.ReactNode;
}) {
  const w = ui.welcome, L = ui.layout;
  const theme = resolveWelcomeTheme(themeId);
  const shown = logos.filter((l) => (l.key === "primary" ? L.showLogoTmn : L.showLogo15));
  const choices = [
    { key: "office" as const, idx: "01", href: welcomeTargets.office, label: w.office, desc: w.officeDesc },
    { key: "site" as const, idx: "02", href: welcomeTargets.site, label: w.site, desc: w.siteDesc },
  ];
  if (L.order === "site-first") choices.reverse();
  const [h1, h2] = splitHeading(w.heading);
  const [brand, brandSub] = splitBrand(w.brand);
  const tab = preview ? -1 : undefined;
  const choicesMode = useThemeLayout && theme.choicesLayout ? theme.choicesLayout : L.choices;
  const cls = [
    "tw",
    `tw-theme-${theme.id}`,
    `tw--h-${L.headingSize}`,
    choicesMode === "row" ? "tw--row" : "",
    L.headingUppercase ? "tw--upper" : "",
    L.align === "left" ? "tw--align-left" : "",
    L.glassPanel ? "tw--glass" : "",
    preview ? "tw--preview" : "",
  ].filter(Boolean).join(" ");

  return (
    <div className={cls}>
      {!preview && <a className="tw-skip" href="#tw-main">{welcomeCopy.skip}</a>}
      <div className="tw-shell">
        <header className="tw-header">
          <Link href="/" className="tw-brand" aria-label={w.brand} tabIndex={tab}>
            {shown.length > 0 && (
              <span className="tw-logos">
                {shown.map((l) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img key={l.key} src={l.src} width={l.width} height={l.height} alt={l.alt} referrerPolicy="no-referrer" />
                ))}
              </span>
            )}
            <span className="tw-brand-type">
              {brandSub && <small>{brandSub}</small>}
              <strong>{brand}</strong>
            </span>
          </Link>
          <div className="tw-actions">
            <ThemeSwitch inert={preview} />
            {session ?? (
              <Link href={welcomeTargets.login} className="tw-login" tabIndex={tab}>
                <span>{w.login}</span><Svg d={ICON.login} size={17} />
              </Link>
            )}
          </div>
        </header>

        <main className="tw-main" id="tw-main">
          <section className="tw-hero" aria-labelledby="tw-title">
            <div className="tw-copy">
              <div className="tw-eyebrow"><span className="tw-eyebrow-rule" aria-hidden /><span>{welcomeCopy.eyebrow}</span></div>
              <h1 id="tw-title">{h1}{h2 && <><br /><span>{h2}</span></>}</h1>
              {w.intro && <p className="tw-lead">{w.intro}</p>}
              <div className="tw-select-panel">
                <div className="tw-select-head">
                  <h2 className="tw-select-title">{welcomeCopy.selection}</h2>
                  <span className="tw-select-meta">2 khối đánh giá</span>
                </div>
                <div className="tw-choices">
                  {choices.map((c) => (
                    <Link key={c.key} href={c.href} className="tw-choice" tabIndex={tab}>
                      {theme.indexedChoices ? (
                        <span className="tw-choice-index" aria-hidden>{c.idx}</span>
                      ) : (
                        <span className="tw-choice-icon"><Svg d={ICON[c.key]} size={22} /></span>
                      )}
                      <span className="tw-choice-copy">
                        <strong>{c.label}</strong>
                        {c.desc && <small>{c.desc}</small>}
                      </span>
                      <Svg d={ICON.arrow} size={19} className="tw-choice-arrow" />
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            <VisualBox site={site} tab={tab}>
              <WelcomePhoto {...photo} />
              <div className="tw-visual-grid" aria-hidden />
              <div className="tw-visual-overlay" aria-hidden />
              <div className="tw-visual-top">
                <span className="tw-visual-tag">{welcomeCopy.visualTag}</span>
                {site && (
                  <span className="tw-visual-domain">{site.label}</span>
                )}
              </div>
              <div className="tw-visual-foot">
                <span className="tw-visual-kicker">{welcomeCopy.visualKicker}</span>
                <p className="tw-visual-title">{welcomeCopy.visualTitle}</p>
                <div className="tw-visual-bar">
                  <span className="tw-visual-sub">Cổng thông tin thi đua nội bộ · 2011–{new Date().getFullYear()}</span>
                  {site && (
                    <span className="tw-site-chip">Mở website <Svg d={ICON.external} size={14} /></span>
                  )}
                </div>
              </div>
            </VisualBox>
          </section>
        </main>

        {(ui.credit.line1 || ui.credit.line2 || footerExtra) && (
          <footer className="tw-footer">
            {ui.credit.line2 && <span>© {new Date().getFullYear()} {ui.credit.line2}</span>}
            {footerExtra && <span className="tw-footer-extra">{footerExtra}</span>}
            {ui.credit.line1 && <span>{ui.credit.line1}</span>}
          </footer>
        )}
      </div>
    </div>
  );
}
