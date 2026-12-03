import { cookies } from "next/headers";
import { route } from "@/lib/http";
import { prisma } from "@/lib/db";
import { SESSION_COOKIE, clearSessionCookie, hashToken } from "@/lib/session";

export const POST = route(async () => {
  const t = (await cookies()).get(SESSION_COOKIE)?.value;
  if (t) await prisma.session.updateMany({ where: { tokenHash: hashToken(t) }, data: { revokedAt: new Date() } });
  await clearSessionCookie();
});
