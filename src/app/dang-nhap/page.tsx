import { themeImage } from "@/lib/theme";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/next-path";
import LoginForm from "./form";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <LoginForm logo={themeImage("logo")} domain={env.companyDomain} next={safeNext((await searchParams).next)} />;
}
