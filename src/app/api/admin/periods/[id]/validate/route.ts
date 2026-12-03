import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { validatePeriod } from "@/server/services/periods";

export const GET = route<{ id: string }>(async (_req, { id }) => {
  await requireAdmin();
  return validatePeriod(id);
});
