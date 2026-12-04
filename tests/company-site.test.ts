import { describe, expect, it } from "vitest";
import { frameAllowed } from "@/lib/company-site";

describe("Nhúng website công ty", () => {
  it("chặn khi X-Frame-Options / frame-ancestors không cho phép", () => {
    expect(frameAllowed(new Headers({}))).toBe(true);
    expect(frameAllowed(new Headers({ "x-frame-options": "SAMEORIGIN" }))).toBe(false);
    expect(frameAllowed(new Headers({ "x-frame-options": "DENY" }))).toBe(false);
    expect(frameAllowed(new Headers({ "content-security-policy": "default-src 'self'; frame-ancestors 'self'" }))).toBe(false);
    expect(frameAllowed(new Headers({ "content-security-policy": "frame-ancestors *" }))).toBe(true);
  });
});
