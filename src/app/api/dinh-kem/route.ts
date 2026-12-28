import { z } from "zod";
import { route } from "@/lib/http";
import { formFileAndFields } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { PDF_MAX_MB, uploadPdf } from "@/server/services/attachments";

/** Cấp 1 đính kèm bản in PDF (thay bản cũ nếu có) */
export const POST = route(async (req) => {
  const a = await requireActor();
  const { file, fields } = await formFileAndFields(req, PDF_MAX_MB);
  const b = z.object({ kind: z.enum(["SITE_KPI", "BTH_SITE"]), refId: z.string().min(1).max(200) }).parse(fields);
  return uploadPdf(a, b.kind, b.refId, file.name, Buffer.from(await file.arrayBuffer()));
});
