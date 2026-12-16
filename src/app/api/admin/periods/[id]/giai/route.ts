import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { deleteCustomAward, saveCustomAward } from "@/server/services/custom-awards";

/** Thêm / sửa giải thưởng bổ sung của đợt (quản trị mục Đợt xét) */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin("dot-xet");
  const b = await jsonBody(req, z.object({ awardId: z.string().nullable().optional(), award: z.unknown() }));
  return saveCustomAward(a, id, b.awardId ?? null, b.award);
});

export const DELETE = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin("dot-xet");
  const b = await jsonBody(req, z.object({ awardId: z.string().min(1) }));
  return deleteCustomAward(a, id, b.awardId);
});
