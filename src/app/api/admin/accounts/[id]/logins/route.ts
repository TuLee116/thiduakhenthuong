import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { loginHistory } from "@/server/services/userCreate";

export const GET = route<{ id: string }>(async (_req, { id }) => loginHistory(await requireAdmin(), id));
