import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { BULK_MAX, bulkAccounts } from "@/server/services/accounts";

const schema = z.object({
  action: z.enum(["temp", "lock", "unlock", "delete"]),
  ids: z.array(z.string().min(1)).max(BULK_MAX).optional(),
  filter: z.object({ search: z.string().max(200).optional(), departmentId: z.string().optional(), status: z.enum(["NOT_ISSUED", "TEMP_VALID", "TEMP_EXPIRED", "CHANGED"]).optional(), active: z.string().optional(), login: z.string().optional(), demo: z.string().optional(), evaluator: z.string().optional() }).optional(),
  reason: z.string().trim().min(1, "Cần nhập lý do").max(500),
  includeChanged: z.boolean().optional(),
});

/** Thao tác hàng loạt trên tài khoản — trả mật khẩu tạm một lần, không lưu đệm */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const r = await bulkAccounts(a, await jsonBody(req, schema));
  return new Response(JSON.stringify(r), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
});
