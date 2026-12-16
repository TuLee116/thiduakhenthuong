import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { getNomination, itemSchema, saveNomination } from "@/server/services/nominations";

export const GET = route<{ id: string }>(async (_req, { id }) => getNomination(await requireActor(), id));

/** Cấp 1 lưu dòng BTH (nội dung khen thưởng, ưu tiên) / phiếu đề xuất */
export const PUT = route<{ id: string }>(async (req, { id }) => saveNomination(await requireActor(), id, await jsonBody(req, itemSchema)));
