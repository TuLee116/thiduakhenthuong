import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { commitImport } from "@/server/services/importExcel";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const { batchId } = await jsonBody(req, z.object({ batchId: z.string() }));
  const r = await commitImport(a, batchId);
  return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
