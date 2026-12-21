import { describe, expect, it } from "vitest";
import { authenticator } from "otplib";
import { prisma } from "@/lib/db";
import { mfaRegenBackup, mfaSetup, mfaVerify } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

describe("MFA — mã dự phòng (passcode dùng 1 lần)", () => {
  it("kích hoạt → 10 mã dự phòng; đăng nhập lại dùng mã dự phòng thay mã 6 số; mã đã dùng không dùng lại; tạo lại mã mới", async () => {
    const f = await buildFixture({ open: false });
    const sess = await prisma.session.create({ data: { userId: f.admin.id, tokenHash: "h".repeat(64), expiresAt: new Date(Date.now() + 3600_000) } });
    let a = await actorOf(f.admin, sess.id);
    const { secret } = await mfaSetup(a);
    const r1 = await mfaVerify(a, authenticator.generate(secret), null);
    expect(r1.backupCodes).toHaveLength(10);
    const code = r1.backupCodes![0];
    // phiên mới (chưa xác thực MFA) dùng mã dự phòng
    const s2 = await prisma.session.create({ data: { userId: f.admin.id, tokenHash: "g".repeat(64), expiresAt: new Date(Date.now() + 3600_000) } });
    a = await actorOf(f.admin, s2.id);
    const r2 = await mfaVerify(a, code.toLowerCase().replace("-", " "), null);
    expect([r2.usedBackup, r2.backupLeft]).toEqual([true, 9]);
    expect((await prisma.session.findUniqueOrThrow({ where: { id: s2.id } })).mfaVerified).toBe(true);
    await expectCode(mfaVerify(a, code, null), "VALIDATION"); // đã dùng
    await expectCode(mfaVerify(a, "ABCD-EFGH", null), "VALIDATION");
    const r3 = await mfaRegenBackup({ ...a, mfaVerified: true }, null);
    expect(r3.backupCodes).toHaveLength(10);
    await expectCode(mfaVerify(a, r1.backupCodes![1], null), "VALIDATION"); // mã cũ hết hiệu lực
    await expectCode(mfaRegenBackup(await actorOf(f.emp), null), "FORBIDDEN");
  });
});
