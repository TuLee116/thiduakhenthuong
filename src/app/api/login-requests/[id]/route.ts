import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { decideLoginRequest } from "@/server/services/login-requests";

/** BKS / quản trị: đồng ý (đăng nhập lại như lần đầu) hoặc từ chối yêu cầu cấp lại đăng nhập */
export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ approve: z.boolean() }));
  return decideLoginRequest(a, id, b.approve);
});
