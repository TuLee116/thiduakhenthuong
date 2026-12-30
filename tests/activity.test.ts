import { createHash } from "crypto";
import { beforeEach, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { _resetSeen, markSeen } from "@/lib/presence";
import { accountActivity, activityAction } from "@/server/services/activity";
import { login } from "@/server/services/accounts";
import { actorOf, buildFixture, expectCode } from "./helpers";

beforeEach(() => _resetSeen());
const sess = (userId: string, token: string, minAgo: number, over = {}) => prisma.session.create({ data: { userId, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 3600_000), lastSeenAt: new Date(Date.now() - minAgo * 60_000), ...over } });

it("online / còn đăng nhập / không; kích hoạt; reset & đăng xuất hàng loạt, bỏ qua quản trị, chính mình và người chưa kích hoạt; giữ dữ liệu", async () => {
  const f = await buildFixture();
  for (const u of [f.admin, f.emp, f.cht, f.tpA, f.tpB]) await prisma.user.update({ where: { id: u.id }, data: { email: `${u.code.toLowerCase()}@tanminhnhan.com.vn`, passwordChangedAt: new Date() } });
  await prisma.user.update({ where: { id: f.empB.id }, data: { email: "empb@tanminhnhan.com.vn", passwordHash: null, isTempPassword: true, passwordChangedAt: null } });
  await sess(f.cht.id, "a", 1); // vừa thao tác
  await sess(f.tpA.id, "b", 30); // mở trang nhưng không bấm gì 30 phút
  await sess(f.tpB.id, "c", 30);
  await sess(f.emp.id, "d", 1, { revokedAt: new Date() });
  markSeen("b");
  const at = async () => new Map((await accountActivity(f.adminA)).map((r) => [r.id, r]));
  let m = await at();
  expect([f.cht, f.tpA, f.tpB, f.emp].map((u) => m.get(u.id)!.live)).toEqual(["ONLINE", "ONLINE", "OPEN", "OFF"]);
  expect([m.get(f.cht.id)!.status, m.get(f.empB.id)!.status, m.get(f.admin.id)!.self]).toEqual(["CHANGED", "NOT_ISSUED", true]);
  await expectCode(accountActivity(await actorOf(f.cht)), "FORBIDDEN");
  await expectCode(activityAction(f.adminA, "reset", [f.cht.id], " "), "VALIDATION");

  expect((await activityAction(f.adminA, "logout", [f.tpB.id, f.admin.id], "test")).done).toBe(1);
  expect((await at()).get(f.tpB.id)).toMatchObject({ live: "OFF", status: "CHANGED" });
  const lists = await prisma.evalAssign.count();
  const r = await activityAction(f.adminA, "reset", [f.cht.id, f.empB.id, f.admin.id], "Dọn sau test");
  expect([r.done, r.skipped.map((x) => x.name).sort()]).toEqual([1, ["ADMIN", "EMPB"]]);
  m = await at();
  expect(m.get(f.cht.id)).toMatchObject({ live: "OFF", status: "NOT_ISSUED" });
  expect(await prisma.evalAssign.count()).toBe(lists);
  await expect(login("cht", "Matkhau12345", null)).rejects.toThrow(); // mật khẩu cũ hết hiệu lực
  expect((await prisma.user.findUniqueOrThrow({ where: { id: f.admin.id } })).passwordHash).toBeTruthy();
});
