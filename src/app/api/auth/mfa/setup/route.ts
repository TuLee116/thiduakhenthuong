import QRCode from "qrcode";
import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { mfaSetup } from "@/server/services/accounts";

export const POST = route(async () => {
  const a = await requireActor();
  const r = await mfaSetup(a);
  return { secret: r.secret, qr: await QRCode.toDataURL(r.uri) };
});
