import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { myTasks } from "@/server/services/dashboard";

export const dynamic = "force-dynamic";

/** Việc đang chờ của tôi (chuông thông báo tự cập nhật, không cần tải lại trang) */
export const GET = route(async () => {
  const t = await myTasks(await requireActor());
  return new Response(JSON.stringify(t.items), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
