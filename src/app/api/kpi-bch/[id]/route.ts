import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { bchInputSchema, dkkcSchema, getBchView, saveBchSheet } from "@/server/services/bch-kpi-sheets";

export const GET = route<{ id: string }>(async (_req, { id }) => getBchView(await requireActor(), id));

/** Lưu số liệu cột đang xử lý (BKS lưu kèm ĐKKC) */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ version: z.number().int(), input: bchInputSchema, dkkc: dkkcSchema.optional() }));
  return saveBchSheet(a, id, b.version, b.input, b.dkkc);
});
