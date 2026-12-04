import type { Metadata } from "next";
import { getUiSettings } from "@/server/services/ui-settings";
import { welcomeLogos } from "@/lib/welcome-logos";
import { welcomePhoto } from "@/lib/welcome-photo";
import { companySite } from "@/lib/company-site";
import { DemoGallery } from "./gallery";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "10 mẫu giao diện đề xuất | Tân Minh Nhân",
  description: "Bộ sưu tập 10 phương án giao diện hiện đại, chuyên nghiệp cho cổng Thi đua – Khen thưởng Tân Minh Nhân.",
};

export default async function DemoThemesPage({
  searchParams,
}: {
  searchParams: Promise<{ mau?: string }>;
}) {
  const [{ mau }, ui, site] = await Promise.all([searchParams, getUiSettings(), companySite()]);
  return (
    <DemoGallery
      ui={ui}
      logos={welcomeLogos()}
      photo={welcomePhoto()}
      site={site}
      initialTheme={mau}
    />
  );
}
