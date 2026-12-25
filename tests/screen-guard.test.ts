import { describe, expect, it } from "vitest";
import { blockedKey } from "@/components/screen-guard";

const k = (key: string, m: Partial<Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", boolean>> = {}) =>
  blockedKey({ key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...m });

describe("Chống sao chép: phím tắt", () => {
  it("chặn mở mã nguồn / công cụ nhà phát triển / lưu trang", () => {
    expect([k("F12"), k("u", { ctrlKey: true }), k("s", { ctrlKey: true }), k("i", { ctrlKey: true, shiftKey: true }), k("i", { metaKey: true, altKey: true })]).toEqual([true, true, true, true, true]);
  });
  it("không cản nhập liệu: chép / dán trong ô, tìm trong trang, in, gõ chữ thường", () => {
    expect([k("c", { ctrlKey: true }), k("v", { ctrlKey: true }), k("f", { ctrlKey: true }), k("p", { ctrlKey: true }), k("u"), k("Tab")]).toEqual([false, false, false, false, false, false]);
  });
});
