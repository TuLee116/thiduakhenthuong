import { NextResponse } from "next/server";
import { route } from "@/lib/http";
import { requireActor } from "@/lib/auth";
import { deleteEvidence, evidenceDownloadUrl } from "@/server/services/evidence";

export const GET = route<{ id: string }>(async (req, { id }) => {
  const url = await evidenceDownloadUrl(await requireActor(), id);
  const res = NextResponse.redirect(new URL(url, req.url), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => deleteEvidence(await requireActor(), id));
