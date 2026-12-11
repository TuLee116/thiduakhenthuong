import { describe, expect, it } from "vitest";
import { flag } from "@/lib/env";

describe("flag (biến bật/tắt)", () => {
  it("chấp nhận true không phân biệt hoa thường", () => {
    for (const v of ["true", "TRUE", "True", " true ", "1", "yes"]) expect(flag(v)).toBe(true);
  });
  it("các giá trị khác là tắt", () => {
    for (const v of [undefined, "", "false", "FALSE", "0", "no"]) expect(flag(v)).toBe(false);
  });
});
