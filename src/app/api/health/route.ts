import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { storageHealthy } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Kết quả gần nhất (5 giây) — gọi dồn không đập vào CSDL */
let last: { at: number; body: object; status: number } | null = null;

export async function GET() {
  if (last && Date.now() - last.at < 5000) return NextResponse.json(last.body, { status: last.status });
  const res = await check();
  last = { at: Date.now(), body: await res.clone().json(), status: res.status };
  return res;
}

async function check() {
  const t = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    // CSDL phải đã áp dụng migration: có bảng lịch sử, không có migration lỗi/dở dang
    const [m] = await prisma.$queryRaw<{ ok: number; bad: number }[]>`
      SELECT count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS ok,
             count(*) FILTER (WHERE finished_at IS NULL AND rolled_back_at IS NULL)::int AS bad
      FROM "_prisma_migrations"`;
    if (!m || m.ok === 0 || m.bad > 0)
      return NextResponse.json({ status: "error", db: "ok", schema: "not_migrated" }, { status: 503 });
    const storage = await storageHealthy();
    return NextResponse.json({ status: "ok", db: "ok", storage: storage ? "configured" : "missing", ms: Date.now() - t });
  } catch (e) {
    // Bảng _prisma_migrations chưa có = CSDL trắng chưa tạo bảng
    const missing = e instanceof Error && /_prisma_migrations|does not exist/.test(e.message);
    return NextResponse.json({ status: "error", db: missing ? "ok" : "down", ...(missing ? { schema: "not_migrated" } : {}) }, { status: 503 });
  }
}
