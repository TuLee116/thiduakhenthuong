import Link from "next/link";
import type { UiSettings } from "@/server/services/ui-settings";
import { welcomeCopy, welcomeTargets } from "@/config/welcome";
import { ThemeSwitch } from "@/components/theme-switch";
import { WelcomeFx } from "@/components/welcome-fx";

export type WelcomeLogo = { key: "primary" | "secondary"; src: string; width: number; height: number; alt: string };

const ICON = {
  home: <path d="M3 11.5 12 4l9 7.5M5.5 9.5V20h13V9.5M10 20v-5h4v5" />,
  arrow: <path d="M5 12h14m-6-6 6 6-6 6" />,
  login: <path d="M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5M3 12h12m-4-4 4 4-4 4" />,
  office: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 7h1m4 0h1M9 11h1m4 0h1M9 15h1m4 0h1m-5 6v-3h4v3" /></>,
  site: <path d="M3 21h18M6 21V4h3v17M3 8h18l-4-4H6M17 8v7m-2 0h4M12 21v-4h8v4" />,
};
/** 2 phần: Văn phòng (7 phòng ban) · Công trình (15 cụm) — vào đăng nhập rồi tới đúng phần việc */
const PARTS = [
  { key: "office" as const, label: "Văn phòng", desc: "7 phòng ban · đánh giá phòng ban & cá nhân văn phòng", next: "/tong-quan" },
  { key: "site" as const, label: "Công trình", desc: "15 cụm công trình · KPI cụm & KPI cá nhân theo chức danh", next: "/kpi-bch" },
];
const Svg = ({ d, size = 22, className }: { d: React.ReactNode; size?: number; className?: string }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>{d}</svg>
);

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
 * Welcome dùng chung cho trang thật ("/") và khung xem trước (Quản trị → Giao diện).
 * Bố cục theo mẫu "Quản trị tài chính": nền gradient Navy→Teal, thẻ trắng ở giữa chứa tiêu đề + 1 nút chính.
 * Chia 2 phần Văn phòng / Công trình: bấm phần → đăng nhập (tài khoản đánh giá) → vào đúng phần việc.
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
  const [h1, h2] = splitHeading(w.heading);
  const [brand, brandSub] = splitBrand(w.brand);
  const tab = preview ? -1 : undefined;
  const cls = [
    "tw",
    `tw--h-${L.headingSize}`,
    L.headingUppercase ? "tw--upper" : "",
    preview ? "tw--preview" : "",
  ].filter(Boolean).join(" ");

  return (
    <div className={cls}>
      {!preview && <a className="tw-skip" href="#tw-main">{welcomeCopy.skip}</a>}
      {!preview && <WelcomeFx />}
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
            {/* Chưa đăng nhập: nút Đăng nhập → vào thẳng Tổng quan; đã đăng nhập: lời chào + Tổng quan */}
            {session ?? (
              <Link href={`${welcomeTargets.login}?next=${encodeURIComponent(welcomeTargets.overview)}`} className="tw-login" tabIndex={tab}>
                <Svg d={ICON.login} size={18} />{w.login || "Đăng nhập"}
              </Link>
            )}
          </div>
        </header>

        <main className="tw-main" id="tw-main">
          <section className="tw-hero" aria-labelledby="tw-title">
            <div className="tw-copy">
              <div className="tw-eyebrow">{welcomeCopy.eyebrow}</div>
              <h1 id="tw-title">{h1}{h2 && <><br /><span>{h2}</span></>}</h1>
              {w.intro && <p className="tw-lead">{w.intro}</p>}
              <div className="tw-select-panel tw-parts">
                {PARTS.map((c) => (
                  <Link key={c.key} href={session ? c.next : `${welcomeTargets.login}?next=${encodeURIComponent(c.next)}`} className="tw-choice" tabIndex={tab}>
                    <span className="tw-choice-icon"><Svg d={ICON[c.key]} size={22} /></span>
                    <span className="tw-choice-copy"><strong>{c.label}</strong><small>{c.desc}</small></span>
                    <Svg d={ICON.arrow} size={19} className="tw-choice-arrow" />
                  </Link>
                ))}
              </div>
              {!session && <p className="tw-parts-hint">{welcomeCopy.loginHint}</p>}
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
