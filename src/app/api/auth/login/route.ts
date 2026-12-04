import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { login } from "@/server/services/accounts";
import { createSession, requestMeta, setSessionCookie } from "@/lib/session";
import { prisma } from "@/lib/db";
import { homeFor } from "@/lib/home";

export const POST = route(async (req) => {
  const { code, password } = await jsonBody(req, z.object({ code: z.string().min(1).max(254), password: z.string().min(1).max(200) }));
  const meta = await requestMeta();
  const r = await login(code, password, meta.ip);
  const token = await createSession(r.userId, meta);
  await setSessionCookie(token);
  const roles = await prisma.userRole.findMany({ where: { userId: r.userId }, select: { role: true } });
  // home: màn hình bắt buộc theo vai trò (HĐQT → Tổng quan); null = theo trang người dùng đã chọn
  return { mustChangePassword: r.mustChangePassword, needMfa: r.needMfa, home: homeFor(roles.map((x) => x.role)) };
});
