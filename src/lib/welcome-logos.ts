import { themeAsset } from "@/lib/theme";
import { welcomeCopy } from "@/config/welcome";
import type { WelcomeLogo } from "@/components/welcome-view";

/** Logo trên Welcome theo thứ tự đã xác nhận: TMN, 15 năm (kích thước nội tại của file) */
export function welcomeLogos(): WelcomeLogo[] {
  const out: WelcomeLogo[] = [];
  const tmn = themeAsset("logo"), y15 = themeAsset("logo-15nam");
  if (tmn) out.push({ key: "primary", ...tmn, alt: welcomeCopy.logoAlt.primary });
  if (y15) out.push({ key: "secondary", ...y15, alt: welcomeCopy.logoAlt.secondary });
  return out;
}
