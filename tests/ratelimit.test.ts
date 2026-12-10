import { describe, expect, it, beforeEach } from "vitest";
import { _resetRateLimits, apiLimit, clientIp, hit, lockInflight } from "@/lib/ratelimit";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { z } from "zod";

beforeEach(() => _resetRateLimits());
const H = (o: Record<string, string>) => new Headers(o);

describe("Chống DDoS / dồn lệnh", () => {
  it("IP: không tin phần đầu X-Forwarded-For do người dùng tự gửi; lấy IP công khai bên phải (proxy thêm)", () => {
    expect(clientIp(H({ "x-forwarded-for": "1.2.3.4, 203.0.113.9" }))).toBe("203.0.113.9"); // 1.2.3.4 là IP giả
    expect(clientIp(H({ "x-forwarded-for": "203.0.113.9, 10.0.0.5" }))).toBe("203.0.113.9"); // bỏ IP nội bộ của proxy
    expect(clientIp(H({ "x-real-ip": "198.51.100.7" }))).toBe("198.51.100.7");
  });

  it("giới hạn tần suất theo cửa sổ; nhóm đăng nhập chặt hơn", () => {
    expect(apiLimit("/api/auth/login", "POST")).toEqual(["auth", 120]);
    expect(apiLimit("/api/reports/export", "GET")[0]).toBe("heavy");
    for (let i = 0; i < 120; i++) expect(hit("auth:x", 120)).toBe(0);
    expect(hit("auth:x", 120)).toBeGreaterThan(0);
    expect(hit("auth:y", 120)).toBe(0); // IP khác không ảnh hưởng
  });

  it("API trả 429 khi dồn yêu cầu; bấm lặp thao tác ghi khi lần trước chưa xong bị từ chối", async () => {
    const h = route(async () => ({ ok: 1 }));
    const req = () => new Request("http://x/api/auth/login", { method: "GET", headers: { "x-forwarded-for": "203.0.113.50" } });
    const codes: number[] = [];
    for (let i = 0; i < 125; i++) codes.push((await h(req(), { params: Promise.resolve({}) })).status);
    expect(codes.filter((c) => c === 200).length).toBe(120);
    expect(codes.at(-1)).toBe(429);

    let release!: () => void;
    const slow = route(async () => { await new Promise<void>((r) => (release = r)); return { ok: 1 }; });
    const post = () => new Request("http://app.local/api/evaluations/1/submit", { method: "POST", headers: { origin: "http://app.local", host: "app.local", cookie: "tdkt_session=abc", "x-forwarded-for": "203.0.113.51" } });
    const first = slow(post(), { params: Promise.resolve({}) });
    await new Promise((r) => setTimeout(r, 5));
    expect((await slow(post(), { params: Promise.resolve({}) })).status).toBe(429); // bấm dồn
    release();
    expect((await first).status).toBe(200);
    expect(lockInflight("tdkt:abc")).not.toBeNull(); // khoá được giải phóng sau khi xong
  });

  it("chặn thân JSON quá lớn", async () => {
    const big = new Request("http://x", { method: "POST", body: JSON.stringify({ a: "x".repeat(2_200_000) }) });
    await expect(jsonBody(big, z.object({ a: z.string() }))).rejects.toThrow();
  });
});
