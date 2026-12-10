import { getUiSettings } from "@/server/services/ui-settings";
import { themeImage } from "@/lib/theme";
import { mailConfigured } from "@/lib/mailer";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";
import LoginForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const ui = await getUiSettings();
  return <LoginForm logo={themeImage("logo")} domain={env.companyDomain} next={safeNext((await searchParams).next)} texts={ui.login} credit={ui.credit} canReset={mailConfigured()} />;
}
