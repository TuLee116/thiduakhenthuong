import { z } from "zod";
import { Role } from "@prisma/client";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { setRoles } from "@/server/services/accounts";

const schema = z.object({
  roles: z.array(z.nativeEnum(Role)),
  scopes: z.array(z.object({ role: z.nativeEnum(Role), allDepartments: z.boolean(), departmentIds: z.array(z.string()) })),
  reason: z.string().trim().min(1, "Cần nhập lý do").max(500),
  repUnits: z.array(z.string().regex(/^(SITE|BLOCK):.+$/)).max(50).optional(),
});

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, schema);
  await setRoles(a, id, b, b.reason);
});
