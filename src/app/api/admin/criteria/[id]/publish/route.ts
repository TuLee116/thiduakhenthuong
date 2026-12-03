import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { publishCriteriaVersion } from "@/server/services/periods";

export const POST = route<{ id: string }>(async (_req, { id }) => publishCriteriaVersion(await requireAdmin(), id));
