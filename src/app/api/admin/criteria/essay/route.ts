import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { deleteEssayTemplate, saveEssayTemplate } from "@/server/services/essay";

/** Mẫu phiếu tự luận: tạo (không id) / sửa (?id=) / xoá (?id=) */
export const POST = route(async (req) => {
  const a = await requireAdmin();
  const id = new URL(req.url).searchParams.get("id");
  return saveEssayTemplate(a, id, await jsonBody(req, z.unknown()));
});
export const DELETE = route(async (req) => {
  const a = await requireAdmin();
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return { ok: false };
  await deleteEssayTemplate(a, id);
  return { ok: true };
});
