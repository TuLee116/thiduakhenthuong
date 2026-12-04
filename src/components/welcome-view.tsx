import Link from "next/link";
import type { UiSettings } from "@/server/services/ui-settings";
import { welcomeCopy, welcomeTargets } from "@/config/welcome";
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

/** Khung ảnh: có website công ty → cả khung là liên kết mở tab mới */
function VisualBox({ site, tab, children }: { site: { url: string; label: string } | null; tab?: number; children: React.ReactNode }) {
  if (!site) return <div className="tw-visual">{children}</div>;
  return <a className="tw-visual tw-visual--link" href={site.url} target="_blank" rel="noopener noreferrer" tabIndex={tab} aria-label={`Mở website công ty ${site.label} (tab mới)`}>{children}</a>;
}

/** "Thi đua & Khen thưởng." → dòng 1 "Thi đua &", dòng 2 (màu nhấn) "Khen thưởng." */
function splitHeading(h: string): [string, string | null] {
  const amp = h.match(/^(.+?\s&)\s+(.+)$/);
  if (amp) return [amp[1], amp[2]];
  const dash = h.match(/^(.+?\s+[–-])\s+(.+)$/);
  if (dash) return [dash[1], dash[2]];
  return [h, null];
}
/** "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân" → tên nổi bật "Tân Minh Nhân" + dòng nhỏ phía trên */
function splitBrand(b: string): [string, string | null] {
  const m = b.match(/^(.*\S)\s+(Tân Minh Nhân)$/i);
  return m ? [m[2], m[1]] : [b, null];
}

/**
 * Welcome dùng chung cho trang thật ("/") và khung xem trước (Quản trị → Giao diện).
 * Thiết kế "Architectural Split × AI-native Workspace": nội dung trái, ảnh công trình phải; không hiện dữ liệu CBNV.
 */
export function WelcomeView({
  ui, logos, session, photo, site = null, preview = false,
}: {
  ui: UiSettings;
  logos: WelcomeLogo[];
  session?: React.ReactNode; // vùng tài khoản khi đã đăng nhập (trang thật)
  photo: { light: string | null; dark: string | null; position: string };
  site?: { url: string; label: string; embed: boolean } | null; // website công ty
  preview?: boolean;
}) {
  const w = ui.welcome, L = ui.layout;
  const shown = logos.filter((l) => (l.key === "primary" ? L.showLogoTmn : L.showLogo15));
  const choices = [
    { key: "office" as const, href: welcomeTargets.office, label: w.office, desc: w.officeDesc },
    { key: "site" as const, href: welcomeTargets.site, label: w.site, desc: w.siteDesc },
  ];
  if (L.order === "site-first") choices.reverse();
  const [h1, h2] = splitHeading(w.heading);
  const [brand, brandSub] = splitBrand(w.brand);
  const tab = preview ? -1 : undefined;
  const cls = ["tw", `tw--h-${L.headingSize}`, L.choices === "row" ? "tw--row" : "", L.headingUppercase ? "tw--upper" : "", preview ? "tw--preview" : ""].join(" ");
  const showEmbed = Boolean(site?.embed && !preview);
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
                  <img key={l.key} src={l.src} width={l.width} height={l.height} alt={l.alt} />
                ))}
              </span>
            )}
            <span className="tw-brand-type">
              {brandSub && <small>{brandSub}</small>}
              <strong>{brand}</strong>
            </span>
          </Link>
          <div className="tw-actions">
            <ThemeSwitch compact inert={preview} />
            {session ?? (
              <Link href={welcomeTargets.login} className="tw-login" tabIndex={tab}>
                <span>{w.login}</span><Svg d={ICON.login} size={17} />
              </Link>
            )}
          </div>
        </header>

        <main className="tw-main" id="tw-main">
          <section className="tw-hero" aria-labelledby="tw-title">
            <div>
              <div className="tw-eyebrow"><i aria-hidden /> {welcomeCopy.eyebrow} <u aria-hidden /></div>
              <h1 id="tw-title">{h1}{h2 && <><br /><span>{h2}</span></>}</h1>
              {w.intro && <p className="tw-lead">{w.intro}</p>}
              <h2 className="tw-select-title">{welcomeCopy.selection}</h2>
              <div className="tw-choices">
                {choices.map((c) => (
                  <Link key={c.key} href={c.href} className="tw-choice" tabIndex={tab}>
                    <span className="tw-choice-icon"><Svg d={ICON[c.key]} size={25} /></span>
                    <span className="tw-choice-copy"><strong>{c.label}</strong>{c.desc && <small>{c.desc}</small>}</span>
                    <Svg d={ICON.arrow} size={19} className="tw-choice-arrow" />
                  </Link>
                ))}
              </div>
            </div>
            {site && showEmbed && (
              // Website công ty nhúng trực tiếp (thu nhỏ, xem như trang thật); nút mở tab mới để duyệt đầy đủ
              <div className="tw-visual tw-visual--site">
                <iframe src={site.url} title={`Website ${site.label}`} loading="lazy" referrerPolicy="no-referrer" />
                <a className="tw-site-bar" href={site.url} target="_blank" rel="noopener noreferrer">
                  <span><i aria-hidden /> {site.label}</span><span className="tw-site-open">Mở website <Svg d={ICON.external} size={15} /></span>
                </a>
              </div>
            )}
            <div className={showEmbed ? "tw-photo-fallback tw-photo-fallback--mobile" : "tw-photo-fallback"}>
              <VisualBox site={site} tab={tab}>
                <WelcomePhoto {...photo} />
                <div className="tw-visual-overlay" aria-hidden />
                <span className="tw-visual-tag"><i aria-hidden /> {welcomeCopy.visualTag}</span>
                <div>
                  <span className="tw-visual-kicker">{welcomeCopy.visualKicker.toUpperCase()}</span>
                  <p className="tw-visual-title">{welcomeCopy.visualTitle}</p>
                  {site && <span className="tw-site-chip">{site.label} <Svg d={ICON.external} size={14} /></span>}
                </div>
              </VisualBox>
            </div>
          </section>
        </main>

        {(ui.credit.line1 || ui.credit.line2) && (
          <footer className="tw-footer">
            {ui.credit.line2 && <span>© {new Date().getFullYear()} {ui.credit.line2}</span>}
            {ui.credit.line1 && <span>{ui.credit.line1}</span>}
          </footer>
        )}
      </div>
    </div>
  );
}
