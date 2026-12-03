import { route } from "@/lib/http";
import { invalid } from "@/lib/errors";
import { requireActor } from "@/lib/auth";
import { uploadEvidence } from "@/server/services/evidence";

export const POST = route<{ id: string }>(async (req, { id }) => {
  const a = await requireActor();
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > 12 * 1024 * 1024) throw invalid("Tệp quá lớn");
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw invalid("Chưa chọn tệp");
  const criterionId = (form.get("criterionId") as string) || null;
  return uploadEvidence(a, id, criterionId, file);
});
