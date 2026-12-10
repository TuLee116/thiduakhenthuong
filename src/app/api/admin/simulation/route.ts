import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { cleanSimulation, simStatus, startSimulation } from "@/server/services/simulation";

/** Mô phỏng đợt xét — chỉ chủ hệ thống (đường dẫn không thuộc mục nào → mặc định "owner") */
export const GET = route(async () => {
  await requireAdmin("owner");
  return simStatus();
});

const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("run"), total: z.number().int().min(60).max(1500), password: z.string().min(1).max(128), live: z.boolean().optional() }),
  z.object({ action: z.literal("clean") }),
]);

export const POST = route(async (req) => {
  const a = await requireAdmin("owner");
  const b = await jsonBody(req, schema);
  if (b.action === "run") return startSimulation(a, { total: b.total, password: b.password, live: b.live });
  return { cleaned: await cleanSimulation(a), status: await simStatus() };
});
