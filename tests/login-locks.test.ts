import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { clearLoginLocks, listLoginLocks, login } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("Mở khoá đăng nhập (quản trị)", () => {
  it("gõ sai ID 5 lần → bị khoá → quản trị thấy và mở khoá ngay; người thường không được", async () => {
    const f = await buildFixture({ open: false });
    for (let i = 0; i < 5; i++) await expectCode(login("hungnguyen", "sai-mat-khau", "1.2.3.4"), "UNAUTHENTICATED");
    await expectCode(login("hungnguyen", "sai-mat-khau", "1.2.3.4"), "RATE_LIMITED");
    const locks = await listLoginLocks(f.adminA);
    expect(locks.map((x) => [x.kind, x.who.startsWith("hungnguyen")])).toContainEqual(["Tài khoản", true]);
    await expectCode(clearLoginLocks(await actorOf(f.emp), null), "FORBIDDEN");
    const key = locks.find((x) => x.kind === "Tài khoản")!.key;
    expect((await clearLoginLocks(f.adminA, key)).cleared).toBe(1);
    expect(await prisma.loginThrottle.count({ where: { key } })).toBe(0);
    await expectCode(login("hungnguyen", "sai-mat-khau", "1.2.3.4"), "UNAUTHENTICATED"); // hết khoá: lại báo sai bình thường
  });
});
