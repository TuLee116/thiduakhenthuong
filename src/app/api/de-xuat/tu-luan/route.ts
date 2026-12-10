import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { proposeEssay, withdrawEssay } from "@/server/services/essay";

/** Đại diện Khối/Ban: đề xuất cá nhân (USER) / lập phiếu tập thể (BLOCK) → phiếu tự luận */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ periodId: z.string().min(1), subjectType: z.enum(["USER", "BLOCK"]), subjectId: z.string().min(1) }));
  return proposeEssay(a, b.periodId, b.subjectType, b.subjectId);
});

export const DELETE = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ sheetId: z.string().min(1) }));
  await withdrawEssay(a, b.sheetId);
  return { ok: true };
});
