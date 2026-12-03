import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { getEvaluationView } from "@/server/services/evaluations";

export const GET = route<{ id: string }>(async (_req, { id }) => getEvaluationView(await requireActor(), id));
