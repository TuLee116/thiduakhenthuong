import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { requestMeta } from "@/lib/session";
import { mfaRegenBackup } from "@/server/services/accounts";

/** Tạo lại mã dự phòng MFA (hiển thị 1 lần) */
export const POST = route(async () => {
  const a = await requireActor();
  const r = await mfaRegenBackup(a, (await requestMeta()).ip);
  return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
