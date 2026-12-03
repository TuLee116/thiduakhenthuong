/**
 * Kiểm thử tải: N phiên đồng thời, mỗi phiên đăng nhập 1 lần rồi lặp các thao tác chính
 * trong D giây. Đo p50/p95/p99 và tỷ lệ lỗi từng thao tác.
 *
 *   BASE_URL=https://staging... LT_PASSWORD=... LT_USERS=150 LT_SECONDS=60 node scripts/loadtest.mjs
 *
 * Yêu cầu: dữ liệu mô phỏng tạo với SEED_ALL_USERS_PASSWORD=true (chỉ staging).
 */
// Nhiều BASE_URL (phân cách dấu phẩy) = mô phỏng nhiều bản chạy song song (replicas)
const BASES = (process.env.BASE_URL ?? "http://localhost:3000").split(",");
const BASE = BASES[0];
const PW = process.env.LT_PASSWORD;
const USERS = Number(process.env.LT_USERS ?? 150);
const SECONDS = Number(process.env.LT_SECONDS ?? 60);
const THINK_MS = Number(process.env.LT_THINK_MS ?? 500);
if (!PW) throw new Error("Cần LT_PASSWORD");

const stats = new Map();
function rec(op, ms, ok) {
  const s = stats.get(op) ?? { t: [], err: 0 };
  s.t.push(ms);
  if (!ok) s.err++;
  stats.set(op, s);
}
async function timed(op, fn) {
  const t = performance.now();
  let ok = false;
  try {
    const r = await fn();
    ok = r.ok;
    return r;
  } catch {
    return null;
  } finally {
    rec(op, performance.now() - t, ok);
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pct = (a, p) => a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];

async function user(i, until) {
  const code = `NV${String(i + 4).padStart(4, "0")}`; // bỏ NV0001–0003 (tài khoản demo thao tác tay)
  let cookie = "";
  const B = BASES[i % BASES.length];
  const req = (path, init = {}) =>
    fetch(B + path, { redirect: "manual", ...init, headers: { cookie, origin: B, "content-type": "application/json", ...(init.headers ?? {}) } });
  const login = await timed("Đăng nhập (Argon2id)", () => req("/api/auth/login", { method: "POST", body: JSON.stringify({ code, password: PW }) }));
  if (!login?.ok) return;
  cookie = (login.headers.get("set-cookie") ?? "").split(";")[0];
  const html = await (await timed("Trang Tự đánh giá", () => req("/tu-danh-gia")))?.text();
  const evId = html?.match(/\/ho-so\/([0-9a-f-]{36})/)?.[1];
  while (Date.now() < until) {
    await timed("Trang Tổng quan", () => req("/"));
    if (evId) {
      const r = await timed("API chi tiết hồ sơ", () => req(`/api/evaluations/${evId}`));
      const v = r?.ok ? await r.json() : null;
      await timed("Trang hồ sơ (SSR)", () => req(`/ho-so/${evId}`));
      if (v?.access?.editStage === 0) {
        const items = v.items.map((it) => ({
          criterionId: it.criterionId,
          input: it.method === "RATIO" ? { numerator: 8, denominator: 10 } : { value: Math.min(Number(it.maxScore), 7) },
        }));
        const s = await timed("Lưu nháp điểm", () => req(`/api/evaluations/${evId}/scores`, { method: "PUT", body: JSON.stringify({ version: v.version, stage: 0, items }) }));
        if (s && !s.ok) await s.text();
      }
    }
    if (i % 10 === 0) await timed("Trang Báo cáo", () => req("/bao-cao"));
    await sleep(THINK_MS * (0.5 + Math.random()));
  }
}

const t0 = Date.now();
const until = t0 + SECONDS * 1000;
console.log(`Tải: ${USERS} phiên đồng thời, ${SECONDS}s, nghỉ ~${THINK_MS}ms giữa lượt → ${BASES.join(", ")}`);
await Promise.all(Array.from({ length: USERS }, (_, i) => user(i, until)));
const dur = (Date.now() - t0) / 1000;
let total = 0, errs = 0;
console.log("\n| Thao tác | Số lượt | p50 (ms) | p95 (ms) | p99 (ms) | Lỗi |");
console.log("|---|---:|---:|---:|---:|---:|");
for (const [op, s] of stats) {
  const a = [...s.t].sort((x, y) => x - y);
  total += a.length;
  errs += s.err;
  console.log(`| ${op} | ${a.length} | ${pct(a, 50).toFixed(0)} | ${pct(a, 95).toFixed(0)} | ${pct(a, 99).toFixed(0)} | ${((s.err / a.length) * 100).toFixed(2)}% |`);
}
console.log(`\nTổng ${total} yêu cầu trong ${dur.toFixed(0)}s (${(total / dur).toFixed(1)} req/s), tỷ lệ lỗi ${((errs / total) * 100).toFixed(2)}%`);
