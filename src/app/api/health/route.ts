import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { storageHealthy } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET() {
  const t = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    const storage = await storageHealthy();
    return NextResponse.json({ status: "ok", db: "ok", storage: storage ? "configured" : "missing", ms: Date.now() - t });
  } catch {
    return NextResponse.json({ status: "error", db: "down" }, { status: 503 });
  }
}
