import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { updateProfile } from "@/server/services/accounts";

/** Sửa thông tin tài khoản (họ tên, email, mã NV, chức vụ, cấp bậc, phòng ban, ghi chú) */
export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({
    fullName: z.string().trim().min(1, "Cần họ tên").max(120),
    email: z.string().trim().max(200).nullable(),
    code: z.string().trim().min(1, "Cần mã NV").max(40),
    positionId: z.string().min(1), gradeId: z.string().min(1), departmentId: z.string().min(1),
    note: z.string().trim().max(1000).nullable(),
  }));
  return updateProfile(a, id, b);
});
