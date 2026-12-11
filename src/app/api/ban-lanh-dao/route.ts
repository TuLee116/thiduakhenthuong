import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { searchPeople, setLeader } from "@/server/services/leaders";

/** Tìm người để gán Ban Lãnh đạo */
export const GET = route(async (req) => {
  const a = await requireActor();
  return searchPeople(a, new URL(req.url).searchParams.get("q") ?? "");
});
/** Gán / gỡ vai trò Cấp 3 – Ban Lãnh đạo */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ userId: z.string().min(1), on: z.boolean(), reason: z.string().trim().min(1, "Cần nhập lý do").max(300) }));
  await setLeader(a, b.userId, b.on, b.reason);
  return { ok: true };
});
