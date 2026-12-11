import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { bchSetupSchema, saveBchSetup, suggestBchAssignments } from "@/server/services/bch-kpi";

/** Lưu mẫu KPI cá nhân theo chức danh + phân công cho đợt đang cấu hình */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  await saveBchSetup(a, id, await jsonBody(req, bchSetupSchema));
  return { ok: true };
});

/** Gợi ý phân công tự động (chưa lưu): chức danh theo chức vụ, cụm theo nơi làm việc, người đánh giá cấp 1 theo quy chế */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ templateId: z.string().min(1), reviewerId: z.string().nullable().optional() }));
  return suggestBchAssignments(a, id, b);
});
