import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { AppError } from "./errors";
import { env } from "./env";
import { logger } from "./logger";

/** Chặn CSRF: yêu cầu thay đổi dữ liệu phải đến từ cùng origin */
export function checkOrigin(req: Request) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!origin) throw new AppError("FORBIDDEN", "Thiếu Origin");
  const o = new URL(origin);
  const allowed = new Set<string>();
  if (host) allowed.add(host);
  if (env.appUrl) allowed.add(new URL(env.appUrl).host);
  if (!allowed.has(o.host)) throw new AppError("FORBIDDEN", "Origin không hợp lệ");
}

export function errorResponse(e: unknown) {
  if (e instanceof AppError) return NextResponse.json({ error: e.message, code: e.code, details: e.details }, { status: e.status });
  if (e instanceof ZodError)
    return NextResponse.json(
      { error: "Dữ liệu không hợp lệ: " + e.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "), code: "VALIDATION" },
      { status: 400 },
    );
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
    return NextResponse.json({ error: "Dữ liệu bị trùng (đã tồn tại)", code: "CONFLICT" }, { status: 409 });
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2034")
    return NextResponse.json({ error: "Xung đột thao tác đồng thời, vui lòng thử lại", code: "CONFLICT" }, { status: 409 });
  logger.error("unhandled", { err: e instanceof Error ? { message: e.message, stack: e.stack } : String(e) });
  return NextResponse.json({ error: "Lỗi hệ thống. Vui lòng thử lại sau." }, { status: 500 });
}

type Ctx<P> = { params: Promise<P> };

export function route<P = Record<string, string>>(fn: (req: Request, params: P) => Promise<unknown>) {
  return async (req: Request, ctx: Ctx<P>) => {
    try {
      checkOrigin(req);
      const out = await fn(req, (await ctx?.params) as P);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
