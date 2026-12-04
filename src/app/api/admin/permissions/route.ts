import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { grantSchema, setAdminGrants } from "@/server/services/admin-perms";

export const PUT = route(async (req) => {
  const a = await requireAdmin("owner");
  await setAdminGrants(a, await jsonBody(req, grantSchema));
});
