import { getUiSettings, UI_DEFAULTS, uiSettingsMeta } from "@/server/services/ui-settings";
import { welcomeLogos } from "@/lib/welcome-logos";
import { themeImage } from "@/lib/theme";
import { fmtDateTime } from "@/lib/labels";
import UiEditor from "./editor";

export const dynamic = "force-dynamic";

export default async function Page() {
  const [ui, meta] = await Promise.all([getUiSettings(), uiSettingsMeta()]);
  return (
    <>
      <div>
        <h1>Giao diện</h1>
        <p className="muted">
          Chỉnh nội dung văn bản và bố cục trang Welcome, trang đăng nhập, dòng ghi nhận. Xem trước ngay bên phải; bấm <b>Lưu</b> để áp dụng cho mọi người.
          {meta ? <> Lần lưu gần nhất: {fmtDateTime(meta.updatedAt)}{meta.by ? ` – ${meta.by}` : ""}.</> : " Đang dùng nội dung mặc định."}
        </p>
      </div>
      <UiEditor initial={ui} defaults={UI_DEFAULTS} logos={welcomeLogos()} loginLogo={themeImage("logo")} />
    </>
  );
}
