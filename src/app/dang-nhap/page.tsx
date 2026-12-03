import { env } from "@/lib/env";
import LoginForm from "./form";

export const dynamic = "force-dynamic";

export default function Page() {
  return <LoginForm domain={env.companyDomain} />;
}
