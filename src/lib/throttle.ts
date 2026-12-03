import { prisma } from "./db";
import { AppError } from "./errors";

/** Đếm lượt sai theo khóa trong cửa sổ thời gian; ném lỗi khi vượt ngưỡng. */
export async function checkThrottle(key: string, limit: number) {
  const row = await prisma.loginThrottle.findUnique({ where: { key } });
  if (row && row.resetAt > new Date() && row.count >= limit) {
    const mins = Math.ceil((row.resetAt.getTime() - Date.now()) / 60000);
    throw new AppError("RATE_LIMITED", `Thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ${mins} phút.`);
  }
}

export async function hitThrottle(key: string, windowMinutes: number) {
  const now = new Date();
  const resetAt = new Date(now.getTime() + windowMinutes * 60000);
  // Upsert nguyên tử bằng SQL để không mất lượt đếm khi đồng thời
  await prisma.$executeRaw`
    INSERT INTO "LoginThrottle" ("key","count","resetAt") VALUES (${key}, 1, ${resetAt})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "LoginThrottle"."resetAt" < ${now} THEN 1 ELSE "LoginThrottle"."count" + 1 END,
      "resetAt" = CASE WHEN "LoginThrottle"."resetAt" < ${now} THEN ${resetAt} ELSE "LoginThrottle"."resetAt" END`;
}

export async function clearThrottle(key: string) {
  await prisma.loginThrottle.deleteMany({ where: { key } });
}
