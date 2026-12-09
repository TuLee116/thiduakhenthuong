import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { siteKpiInputSchema } from "@/server/kpi/site-kpi";
import { getSheetView, saveSheet } from "@/server/services/site-kpi-sheets";

export const GET = route<{ id: string }>(async (_req, { id }) => getSheetView(await requireActor(), id));

/** Lưu số liệu cột đang xử lý */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ version: z.number().int(), input: siteKpiInputSchema }));
  return saveSheet(a, id, b.version, b.input);
});
