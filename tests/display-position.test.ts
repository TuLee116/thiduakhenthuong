import { expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { displayPosition } from "@/server/services/votes";
import { actorOf, buildFixture } from "./helpers";

it("Tên hiển thị: Ban Điều hành và người không có vai trò → chức vụ; BKS, Lãnh đạo, chủ hệ thống, Cấp 1 thường → giữ vai trò", async () => {
  const f = await buildFixture({ open: false });
  const g = await prisma.grade.create({ data: { code: "2B", name: "2B" } });
  const p = await prisma.position.create({ data: { code: "GDDA", name: "Giám đốc Dự án" } });
  await prisma.user.updateMany({ where: { id: { in: [f.cht.id, f.viewer.id] } }, data: { gradeId: g.id, positionId: p.id } });
  const of = async (u: { id: string }, x = {}) => displayPosition({ ...(await actorOf(await prisma.user.findUniqueOrThrow({ where: { id: u.id } }))), ...x });
  expect(await of(f.cht)).toBe("Giám đốc Dự án"); // Ban Điều hành kiêm Cấp 1
  expect(await of(f.emp)).toBe("Kỹ sư"); // không vai trò
  expect(await of(f.tpA)).toBeNull(); // Cấp 1, không thuộc Ban Điều hành
  expect(await of(f.viewer)).toBeNull(); // BKS
  await prisma.user.update({ where: { id: f.cht.id }, data: { titleText: "Giám đốc Dự án Cơ điện" } });
  expect(await of(f.cht)).toBe("Giám đốc Dự án Cơ điện");
});
