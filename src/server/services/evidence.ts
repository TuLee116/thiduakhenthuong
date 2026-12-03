import { randomUUID } from "crypto";
import path from "path";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { audit } from "@/lib/audit";
import { forbidden, invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";
import { ALLOWED_TYPES, deleteObject, putObject, signedDownloadUrl, sniffType } from "@/lib/storage";
import { accessFor, getEvaluationView } from "./evaluations";

async function loadForAccess(id: string) {
  const ev = await prisma.evaluation.findUnique({
    where: { id },
    include: {
      period: true,
      steps: { orderBy: { level: "asc" }, include: { approver: { select: { id: true, code: true, fullName: true } } } },
      items: { include: { criterion: true, scores: true } },
      evidences: { where: { deletedAt: null } },
      subjectUser: { select: { id: true, code: true, fullName: true } },
    },
  });
  if (!ev) throw notFound();
  return ev;
}

const MAX_FILES_PER_EVAL = 30;

export async function uploadEvidence(actor: Actor, evaluationId: string, criterionId: string | null, file: File) {
  const ev = await loadForAccess(evaluationId);
  const acc = accessFor(actor, ev);
  if (!acc.canView) throw notFound();
  if (!acc.canManageEvidence) throw forbidden("Chỉ người lập được thêm minh chứng khi hồ sơ ở trạng thái nháp/trả bổ sung");
  if (criterionId && !ev.items.some((i) => i.criterionId === criterionId)) throw invalid("Tiêu chí không thuộc hồ sơ");
  if (ev.evidences.length >= MAX_FILES_PER_EVAL) throw invalid(`Tối đa ${MAX_FILES_PER_EVAL} tệp minh chứng mỗi hồ sơ`);
  const max = env.evidenceMaxMb * 1024 * 1024;
  if (file.size > max) throw invalid(`Tệp vượt quá ${env.evidenceMaxMb} MB`);
  if (file.size === 0) throw invalid("Tệp rỗng");
  const ext = path.extname(file.name).toLowerCase();
  const declared = Object.entries(ALLOWED_TYPES).find(([, exts]) => exts.includes(ext))?.[0];
  if (!declared) throw invalid("Chỉ nhận PDF, JPG, PNG, XLSX, DOCX");
  const buf = Buffer.from(await file.arrayBuffer());
  const sniff = sniffType(buf);
  const okSig = sniff === declared || (sniff === "zip" && (ext === ".xlsx" || ext === ".docx"));
  if (!okSig) throw invalid("Nội dung tệp không khớp định dạng");
  const safeName = file.name.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").slice(0, 200);
  const key = `evidence/${ev.periodId}/${ev.id}/${randomUUID()}${ext}`;
  await putObject(key, buf, declared);
  const e = await prisma.evidence.create({
    data: { evaluationId, criterionId, objectKey: key, fileName: safeName, mimeType: declared, size: file.size, uploadedById: actor.id },
  });
  await audit({ actorId: actor.id, action: "evidence.uploaded", entityType: "Evaluation", entityId: evaluationId, after: { evidenceId: e.id, fileName: safeName, size: file.size, criterionId } });
  return { id: e.id };
}

export async function deleteEvidence(actor: Actor, evidenceId: string) {
  const e = await prisma.evidence.findUnique({ where: { id: evidenceId } });
  if (!e || e.deletedAt) throw notFound();
  const ev = await loadForAccess(e.evaluationId);
  const acc = accessFor(actor, ev);
  if (!acc.canView) throw notFound();
  if (!acc.canManageEvidence) throw forbidden("Không thể xóa minh chứng ở trạng thái hiện tại");
  await prisma.evidence.update({ where: { id: evidenceId }, data: { deletedAt: new Date() } });
  await deleteObject(e.objectKey).catch(() => undefined);
  await audit({ actorId: actor.id, action: "evidence.deleted", entityType: "Evaluation", entityId: e.evaluationId, before: { evidenceId, fileName: e.fileName } });
}

/** Liên kết tải ngắn hạn — chỉ cấp sau khi kiểm tra quyền xem hồ sơ */
export async function evidenceDownloadUrl(actor: Actor, evidenceId: string) {
  const e = await prisma.evidence.findUnique({ where: { id: evidenceId } });
  if (!e || e.deletedAt) throw notFound();
  await getEvaluationView(actor, e.evaluationId); // ném NOT_FOUND nếu không có quyền
  await audit({ actorId: actor.id, action: "evidence.downloaded", entityType: "Evaluation", entityId: e.evaluationId, after: { evidenceId } });
  return signedDownloadUrl(e.objectKey, e.fileName);
}
