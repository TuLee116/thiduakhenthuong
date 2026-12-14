import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { blockKpiInputSchema } from "@/server/kpi/block-kpi";
import { getBlockView, saveBlockSheet } from "@/server/services/block-kpi-sheets";

export const GET = route<{ id: string }>(async (_req, { id }) => getBlockView(await requireActor(), id));

/** Lưu số liệu cột đang xử lý */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ version: z.number().int(), input: blockKpiInputSchema }));
  return saveBlockSheet(a, id, b.version, b.input);
});
