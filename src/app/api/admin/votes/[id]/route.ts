import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { addVoter, deleteCampaign, updateCampaign, voteConfigSchema } from "@/server/services/votes";

export const PUT = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ version: z.number().int(), data: voteConfigSchema }));
  await updateCampaign(a, id, b.version, b.data);
});

/** Thêm 1 người vào danh sách bình chọn (phát sinh) — kể cả khi đang bình chọn */
export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ addVoterId: z.string().min(1) }));
  await addVoter(a, id, b.addVoterId);
});

export const DELETE = route<{ id: string }>(async (req, { id }) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ reason: z.string().trim().min(1, "Cần nêu lý do").max(500) }));
  await deleteCampaign(a, id, b.reason);
});
