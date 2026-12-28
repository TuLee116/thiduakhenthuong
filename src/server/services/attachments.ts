/**
 * BẢN IN PDF đính kèm — điều kiện bắt buộc trước khi Cấp 1 gửi BKS:
 *  - SITE_KPI: phiếu KPI tập thể Cụm công trình (refId = id phiếu)
 *  - BTH_SITE: BTH đề xuất cá nhân công trình của 1 người đánh giá Cấp 1 trong đợt (refId = "đợt:người đề xuất", chung mọi cụm)
 * Nội dung tệp nằm trong CSDL (không phụ thuộc đĩa của dịch vụ web — không mất khi deploy, sao lưu cùng dữ liệu).
 */
import { createHash } from "crypto";
import { PeriodStatus } from "@prisma/client";
import { prisma, type Tx } from "@/lib/db";
import { audit } from "@/lib/audit";
import { conflict, forbidden, invalid, notFound } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { canSeePeriod, isSimPeriod } from "@/lib/demo";
import { isLevel2, isLevel3 } from "@/lib/levels";
import { sheetAccess } from "./site-kpi-sheets";

export const PDF_MAX_MB = 15;
/** Giữ bản đang dùng + 2 bản cũ gần nhất để đối chiếu; cũ hơn thì xoá cho nhẹ CSDL */
const KEEP_OLD = 2;
export type AttachKind = "SITE_KPI" | "BTH_SITE";
export type AttachInfo = { id: string; fileName: string; size: number; at: string; by: string };
export const bthRef = (periodId: string, proposerId: string) => `${periodId}:${proposerId}`;

const INFO = { id: true, refId: true, fileName: true, size: true, createdAt: true, uploadedByName: true } as const;
const toInfo = (x: { id: string; fileName: string; size: number; createdAt: Date; uploadedByName: string }): AttachInfo => ({ id: x.id, fileName: x.fileName, size: x.size, at: x.createdAt.toISOString(), by: x.uploadedByName });

/** Tệp đang dùng của nhiều phiếu / BTH (không đọc nội dung) */
export async function activeAttachments(kind: AttachKind, refIds: string[]) {
  if (!refIds.length) return new Map<string, AttachInfo>();
  const rows = await prisma.attachment.findMany({ where: { kind, refId: { in: [...new Set(refIds)] }, replacedAt: null }, select: INFO });
  return new Map(rows.map((x) => [x.refId, toInfo(x)]));
}

/** Kiểm tra trước khi gửi BKS. Đợt MÔ PHỎNG không bắt buộc (dữ liệu sinh tự động). */
export async function pdfRequired(periodId: string) {
  const p = await prisma.period.findUnique({ where: { id: periodId }, select: { isDemo: true, code: true } });
  return !!p && !isSimPeriod(p);
}
export async function requirePdf(kind: AttachKind, refId: string, periodId: string) {
  if (!(await pdfRequired(periodId))) return;
  if (!(await prisma.attachment.count({ where: { kind, refId, replacedAt: null } }))) throw invalid("Chưa có tài liệu đính kèm (PDF: Biên bản họp Hội đồng xét thi đua khen thưởng của cụm công trình) — tải lên trước khi gửi Ban Kiểm soát");
}

/** Bỏ tệp đang dùng (phiếu đánh giá lại từ đầu → phải đính kèm bản in mới) */
export const retireAttachment = (tx: Tx, kind: AttachKind, refId: string) => tx.attachment.updateMany({ where: { kind, refId, replacedAt: null }, data: { replacedAt: new Date() } });

async function access(actor: Actor, kind: AttachKind, refId: string) {
  if (kind === "SITE_KPI") {
    const s = await prisma.siteKpiSheet.findUnique({ where: { id: refId }, include: { period: true } });
    if (!s) throw notFound("Không tìm thấy phiếu KPI cụm");
    const acc = sheetAccess(actor, s);
    return { periodId: s.periodId, view: acc.view, edit: acc.canSubmit };
  }
  const [periodId, proposerId] = refId.split(":");
  const p = periodId && proposerId ? await prisma.period.findUnique({ where: { id: periodId } }) : null;
  if (!p) throw notFound("Không tìm thấy đợt xét");
  const mine = proposerId === actor.id;
  const lists = await prisma.nominationList.findMany({ where: { periodId, proposerId, unitType: "SITE" }, select: { status: true } });
  if (!lists.length) throw notFound("Chưa có danh sách đề xuất");
  return {
    periodId,
    view: canSeePeriod(actor, p) && (mine || isLevel2(actor) || isLevel3(actor) || !!actor.seesAllResults || canAdmin(actor, "dot-xet")),
    edit: mine && !p.paused && ((p.status === PeriodStatus.OPEN && lists.some((l) => l.status === "DRAFT")) || ((p.status === PeriodStatus.OPEN || p.status === PeriodStatus.CLOSED) && lists.some((l) => l.status === "RETURNED"))),
  };
}

/** Đúng là PDF (theo nội dung, không theo đuôi tệp) và không bị cụt */
export function assertPdf(buf: Buffer) {
  if (!buf.length) throw invalid("Tệp rỗng");
  if (buf.length > PDF_MAX_MB * 1024 * 1024) throw invalid(`File tối đa ${PDF_MAX_MB} MB`);
  if (!buf.subarray(0, 1024).includes("%PDF-")) throw invalid("Tệp không phải PDF — scan hoặc xuất tài liệu thành PDF rồi tải lên");
  if (!buf.subarray(-4096).includes("%%EOF")) throw invalid("Tệp PDF bị lỗi hoặc tải chưa đủ — xuất lại PDF rồi thử lại");
}
const cleanName = (n: string) => (n.normalize("NFC").replace(/[\u0000-\u001f\u007f<>:"/\\|?*]/g, " ").replace(/\s+/g, " ").trim().slice(-150) || "tai-lieu.pdf").replace(/(\.pdf)?$/i, ".pdf");

export async function uploadPdf(actor: Actor, kind: AttachKind, refId: string, name: string, buf: Buffer): Promise<AttachInfo> {
  const acc = await access(actor, kind, refId);
  if (!acc.edit) throw forbidden("Chỉ người đánh giá Cấp 1 đính kèm tài liệu, khi phiếu chưa gửi hoặc bị trả lại");
  assertPdf(buf);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  return prisma.$transaction(async (tx) => {
    await retireAttachment(tx, kind, refId);
    const a = await tx.attachment.create({ data: { kind, refId, periodId: acc.periodId, fileName: cleanName(name), size: buf.length, sha256, data: new Uint8Array(buf), uploadedById: actor.id, uploadedByName: actor.fullName }, select: INFO });
    // Đọc lại từ CSDL để chắc chắn đã lưu đủ, đúng từng byte
    const [chk] = await tx.$queryRaw<{ h: string }[]>`SELECT encode(sha256("data"), 'hex') AS h FROM "Attachment" WHERE "id" = ${a.id}`;
    if (chk?.h !== sha256) throw conflict("Lưu tệp chưa trọn vẹn — vui lòng tải lại");
    const old = await tx.attachment.findMany({ where: { kind, refId, replacedAt: { not: null } }, orderBy: { createdAt: "desc" }, skip: KEEP_OLD, select: { id: true } });
    if (old.length) await tx.attachment.deleteMany({ where: { id: { in: old.map((x) => x.id) } } });
    await audit({ actorId: actor.id, action: "attachment.uploaded", entityType: "Attachment", entityId: a.id, after: { kind, refId, fileName: a.fileName, size: a.size, sha256 } }, tx);
    return toInfo(a);
  }, { timeout: 60_000 });
}

export async function readPdf(actor: Actor, id: string) {
  const a = await prisma.attachment.findUnique({ where: { id }, select: { kind: true, refId: true } });
  if (!a) throw notFound("Không tìm thấy tệp");
  if (!(await access(actor, a.kind as AttachKind, a.refId)).view) throw forbidden("Bạn không có quyền xem tệp này");
  return prisma.attachment.findUniqueOrThrow({ where: { id }, select: { fileName: true, data: true, size: true } });
}
