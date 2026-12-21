import { describe, expect, it } from "vitest";
import { mucFor } from "@/server/services/access";
import { actorOf, buildFixture } from "./helpers";

describe("Tổng quan / Kết quả: Cấp 1 chỉ thấy giải có người mình chấm", () => {
  it("chấm CBNV văn phòng → không thấy Giải Cá nhân Công trình; chấm CBNV công trường → thấy; người xem toàn bộ → cả 4", async () => {
    const f = await buildFixture({ open: false });
    expect(await mucFor(await actorOf(f.tpB))).toEqual(["vp"]); // TPB chấm EMPB (văn phòng)
    expect(await mucFor(await actorOf(f.cht))).toEqual(["cum", "ct"]); // đại diện cụm CT-A, chấm EMP (công trường)
    expect(await mucFor(await actorOf(f.tpA))).toEqual(["pb", "ct", "vp"]); // đại diện Khối TC, chấm EMP + EMPVP
    expect(await mucFor(await actorOf(f.viewer))).toEqual(["cum", "pb", "ct", "vp"]);
  });
});
