import { themeImage } from "@/lib/theme";
import { welcomeAssets } from "@/config/welcome";

/** Ảnh công trình cho Welcome (sáng/tối) lấy từ public/theme theo cấu hình */
export function welcomePhoto() {
  return { light: themeImage(welcomeAssets.heroLight), dark: themeImage(welcomeAssets.heroDark), position: welcomeAssets.photoPosition };
}
