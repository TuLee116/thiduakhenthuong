import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { updateProfile } from "@/server/services/accounts";
import { setUserEvaluators } from "@/server/services/assignments";

/** Sửa thông tin tài khoản (họ tên, email, chức vụ, cấp bậc, phòng ban, ghi chú, người đánh giá) */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({
    fullName: z.string().trim().min(1, "Cần họ tên").max(120),
    email: z.string().trim().max(200).nullable(),
    positionId: z.string().min(1), gradeId: z.string().min(1), departmentId: z.string().min(1),
    note: z.string().trim().max(1000).nullable(),
    evaluatorIds: z.array(z.string()).max(3).optional(),
  }));
  const { evaluatorIds, ...p } = b;
  await updateProfile(a, id, p);
  if (evaluatorIds) await setUserEvaluators(a, id, evaluatorIds);
  return { ok: true };
});
