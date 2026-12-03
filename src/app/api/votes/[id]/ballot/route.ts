import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { ballotSchema, submitBallot } from "@/server/services/votes";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  return submitBallot(a, id, await jsonBody(req, ballotSchema));
});
