import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { notFound } from "@/lib/errors";
import { POLICY_KEYS, policyInputSchema, savePolicy, type PolicyKey } from "@/server/services/access";

export const PUT = route<{ key: string }>(async (req, { key }) => {
  const a = await requireAdmin();
  const k = key.toUpperCase();
  if (!Object.values(POLICY_KEYS).includes(k as PolicyKey)) throw notFound();
  await savePolicy(a, k as PolicyKey, await jsonBody(req, policyInputSchema));
});
