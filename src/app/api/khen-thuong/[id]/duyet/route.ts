import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { reviewNomination, reviewSchema } from "@/server/services/nominations";

/** BKS / Lãnh đạo: ghi chú + điều chỉnh ưu tiên (kèm lý do) */
export const POST = route<{ id: string }>(async (req, { id }) => reviewNomination(await requireActor(), id, await jsonBody(req, reviewSchema)));
