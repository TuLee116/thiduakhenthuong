import { route } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { pulse } from "@/lib/pulse";
import { sessionOf } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Số liệu có gì mới không? Chỉ trả 1 con số trong bộ nhớ (không hỏi CSDL, không chứa dữ liệu) nên hỏi dày vẫn nhẹ */
export const GET = route(async (req) => {
  if (!sessionOf(req.headers.get("cookie"))) throw new AppError("UNAUTHENTICATED", "Chưa đăng nhập");
  return new Response(JSON.stringify({ v: pulse() }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
