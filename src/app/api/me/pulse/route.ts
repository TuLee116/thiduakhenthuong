import { route } from "@/lib/http";
import { AppError } from "@/lib/errors";
import { pulse } from "@/lib/pulse";
import { markSeen } from "@/lib/presence";
import { sessionOf } from "@/lib/ratelimit";

export const dynamic = "force-dynamic";

/** Số liệu có gì mới không? Chỉ trả 1 con số trong bộ nhớ (không hỏi CSDL, không chứa dữ liệu) nên hỏi dày vẫn nhẹ */
export const GET = route(async (req) => {
  const token = sessionOf(req.headers.get("cookie"));
  if (!token) throw new AppError("UNAUTHENTICATED", "Chưa đăng nhập");
  markSeen(token); // biết ai đang mở trang (Quản trị → Tình trạng tài khoản)
  return new Response(JSON.stringify({ v: pulse() }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
