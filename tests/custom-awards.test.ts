import { describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { deleteCustomAward, listCustomAwards, saveCustomAward } from "@/server/services/custom-awards";
import { buildFixture, expectCode } from "./helpers";

describe("Giải thưởng bổ sung của đợt", () => {
  it("thêm (mã tiêu chí tự đánh), sửa, xoá; bắt buộc tên", async () => {
    const f = await buildFixture({ open: false });
    await expectCode(saveCustomAward(f.adminA, f.period.id, null, { name: " ", kind: "CA_NHAN", criteria: [] }), "VALIDATION");
    const { id } = await saveCustomAward(f.adminA, f.period.id, null, { name: "Giải Sáng kiến", kind: "CA_NHAN", criteria: [{ name: "Tính mới" }, { code: "B", name: "Hiệu quả (giá trị làm lợi)", max: 40 }] });
    expect(await listCustomAwards(f.period.id)).toEqual([{ id, name: "Giải Sáng kiến", kind: "CA_NHAN", description: "", criteria: [{ code: "TC 01", name: "Tính mới", max: null }, { code: "B", name: "Hiệu quả (giá trị làm lợi)", max: 40 }] }]);
    await saveCustomAward(f.adminA, f.period.id, id, { name: "Giải Sáng kiến – Cải tiến", kind: "TAP_THE", description: " Cho cá nhân có sáng kiến ", criteria: [] });
    expect((await listCustomAwards(f.period.id))[0]).toMatchObject({ name: "Giải Sáng kiến – Cải tiến", kind: "TAP_THE", description: "Cho cá nhân có sáng kiến", criteria: [] });
    await deleteCustomAward(f.adminA, f.period.id, id);
    expect(await prisma.customAward.count()).toBe(0);
  });
});
