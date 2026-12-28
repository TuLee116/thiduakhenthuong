/**
 * DANH HIỆU ĐỀ XUẤT KHEN THƯỞNG (cột "Nội dung khen thưởng" của BTH) — BKS / quản trị tự đặt toàn bộ danh sách.
 *  - Mọi danh hiệu như nhau: đổi tên, tên ngắn, cần ghi rõ, ẩn / hiện, xếp thứ tự, thêm, xóa (không có danh hiệu cố định).
 *  - Xóa danh hiệu đang có người được đề xuất: bắt buộc chọn danh hiệu khác để chuyển các đề xuất đó sang (ghi nhật ký).
 *  - Trần suất (BKS đặt) theo mã danh hiệu; xóa danh hiệu thì bỏ luôn trần của nó.
 *  - Ẩn = Cấp 1 không chọn mới được; người đang giữ danh hiệu đó vẫn giữ nguyên.
 *  - Điều kiện thời gian làm việc từng danh hiệu: Tất cả / Đủ 6 tháng / Chưa đủ 6 tháng (mặc định Xuất sắc, Tốt = đủ 6 tháng).
 * Lưu ở SiteSetting key "nomination-awards" (dùng chung mọi đợt). Chưa lưu lần nào → danh sách khởi tạo 3 danh hiệu
 * (Xuất sắc / Tốt / Khác — các mã cũ XS / TOT / KHAC của dữ liệu đã có), sửa / xóa được như mọi danh hiệu khác.
 */
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { isLevel2 } from "@/lib/levels";

const KEY = "nomination-awards";
/** Danh hiệu chính (giải Cá nhân Công trình / Khối) — không thuộc Giải khác */
export const MAIN_AWARDS = ["XS", "TOT"];
/** Giải khác = mọi danh hiệu ngoài 2 giải chính. Mỗi Cấp 1 chỉ đề xuất 1 người cho 1 giải khác trong cả đợt */
export const isOtherAward = (code: string) => !!code && !MAIN_AWARDS.includes(code);
/** Điều kiện thời gian làm việc (tính đến cuối kỳ): ALL = mọi CBNV · FULL = chỉ CBNV đủ 6 tháng · NEW = chỉ CBNV chưa đủ 6 tháng */
export type Tenure = "ALL" | "FULL" | "NEW";
export type AwardTitle = { code: string; name: string; short: string; needsText: boolean; active: boolean; tenure: Tenure };
/** Danh hiệu cho được người này không (short = chưa đủ 6 tháng) */
export const tenureOk = (t: Pick<AwardTitle, "tenure"> | undefined, short: boolean) => !t || t.tenure === "ALL" || (t.tenure === "FULL" ? !short : short);
/** Mặc định khi danh hiệu chưa đặt điều kiện: 2 giải chính (Xuất sắc / Tốt) chỉ CBNV đủ 6 tháng, còn lại mọi CBNV */
const defTenure = (code: string): Tenure => (code === "XS" || code === "TOT" ? "FULL" : "ALL");

const INITIAL: AwardTitle[] = [
  { code: "XS", name: "Hoàn thành xuất sắc nhiệm vụ", short: "Xuất sắc", needsText: false, active: true, tenure: "FULL" },
  { code: "TOT", name: "Hoàn thành tốt nhiệm vụ", short: "Tốt", needsText: false, active: true, tenure: "FULL" },
  { code: "KHAC", name: "Khác", short: "Khác", needsText: true, active: true, tenure: "ALL" },
];

const itemSchema = z.object({
  code: z.string().trim().max(10).optional().default(""),
  name: z.string().trim().min(1, "Tên danh hiệu không được để trống").max(150),
  short: z.string().trim().max(30).optional().default(""),
  needsText: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
  tenure: z.enum(["ALL", "FULL", "NEW"]).optional(),
});
export const awardTitlesSchema = z.object({
  items: z.array(itemSchema).min(1, "Cần ít nhất 1 danh hiệu").max(30),
  /** Danh hiệu bị xóa còn người được đề xuất → chuyển sang mã này: { mã bị xóa: mã nhận } */
  moves: z.record(z.string().max(10), z.string().max(10)).optional().default({}),
});

/** Giá trị lưu: { items, seq } (seq = số lớn nhất của mã D… đã cấp — không cấp lại mã của danh hiệu đã xóa); bản cũ: mảng */
const itemsOf = (raw: unknown) => (raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as { items?: unknown }).items : raw);
const seqOf = (raw: unknown) => (raw && typeof raw === "object" && !Array.isArray(raw) ? Number((raw as { seq?: unknown }).seq) || 0 : 0);

function normalize(raw: unknown): AwardTitle[] | null {
  const p = z.array(itemSchema).safeParse(itemsOf(raw));
  if (!p.success) return null;
  const out: AwardTitle[] = [];
  for (const x of p.data) if (x.code && !out.some((y) => y.code === x.code)) out.push({ code: x.code, name: x.name, short: x.short || x.name, needsText: x.needsText, active: x.active, tenure: x.tenure ?? defTenure(x.code) });
  return out.length ? out : null;
}

/** Danh sách danh hiệu theo thứ tự hiển thị (gồm cả danh hiệu đang ẩn). Đọc thẳng CSDL mỗi lần — không đệm. */
export async function awardTitles(db: Pick<Prisma.TransactionClient, "siteSetting"> = prisma): Promise<AwardTitle[]> {
  const row = await db.siteSetting.findUnique({ where: { key: KEY } });
  return normalize(row?.value ?? null) ?? INITIAL;
}

export const awardName = (list: AwardTitle[], code: string) => list.find((x) => x.code === code)?.name ?? code;

export const canEditAwards = (a: Actor) => isLevel2(a) || canAdmin(a, "dot-xet");

/** Số đề xuất đang dùng từng danh hiệu (mọi đợt) */
export async function awardUsage(db: Pick<Prisma.TransactionClient, "nomination"> = prisma) {
  const rows = await db.nomination.groupBy({ by: ["award"], _count: true });
  return Object.fromEntries(rows.map((r) => [r.award, r._count])) as Record<string, number>;
}

/** Lưu toàn bộ danh sách: giữ thứ tự gửi lên; mã mới tự cấp D1, D2…; xóa danh hiệu đang dùng phải kèm chỗ chuyển */
export async function saveAwardTitles(actor: Actor, input: unknown) {
  if (!canEditAwards(actor)) throw forbidden();
  const { items, moves } = awardTitlesSchema.parse(input);
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${KEY}))`;
    const row = await tx.siteSetting.findUnique({ where: { key: KEY } });
    const before = normalize(row?.value ?? null) ?? INITIAL;
    const used = await awardUsage(tx);
    const known = new Set([...before.map((x) => x.code), ...Object.keys(used)]);
    let n = Math.max(seqOf(row?.value), ...[...known].map((c) => Number(/^D(\d+)$/.exec(c)?.[1] ?? 0)));
    const out: AwardTitle[] = [];
    for (const x of items) {
      let code = x.code;
      if (code && !known.has(code)) throw invalid(`Mã danh hiệu “${code}” không tồn tại`);
      if (!code) code = `D${++n}`;
      if (out.some((y) => y.code === code)) throw invalid(`Trùng mã danh hiệu “${code}”`);
      if (out.some((y) => y.name.toLowerCase() === x.name.toLowerCase())) throw invalid(`Trùng tên danh hiệu “${x.name}”`);
      out.push({ code, name: x.name, short: x.short || x.name, needsText: x.needsText, active: x.active, tenure: x.tenure ?? defTenure(code) });
    }
    if (!out.some((x) => x.active)) throw invalid("Cần ít nhất 1 danh hiệu đang dùng");

    // Danh hiệu bị xóa: còn người được đề xuất → phải chuyển sang danh hiệu còn lại, đang dùng
    const removed = before.map((x) => x.code).filter((c) => !out.some((y) => y.code === c));
    const moved: Record<string, { to: string; count: number }> = {};
    for (const code of removed) {
      const cnt = used[code] ?? 0;
      if (!cnt) continue;
      const to = moves[code];
      const target = out.find((y) => y.code === to);
      if (!target) throw invalid(`“${awardName(before, code)}” đang có ${cnt} người được đề xuất — chọn danh hiệu để chuyển sang trước khi xóa`);
      if (!target.active) throw invalid(`Không chuyển sang danh hiệu đang ẩn “${target.name}”`);
      await tx.nomination.updateMany({ where: { award: code }, data: { award: to } });
      moved[code] = { to, count: cnt };
    }
    // Bỏ trần suất của danh hiệu đã xóa
    if (removed.length) {
      for (const l of await tx.nominationLimit.findMany({ select: { id: true, awardCaps: true } })) {
        const caps = (l.awardCaps && typeof l.awardCaps === "object" && !Array.isArray(l.awardCaps) ? l.awardCaps : {}) as Record<string, unknown>;
        if (!removed.some((c) => c in caps)) continue;
        await tx.nominationLimit.update({ where: { id: l.id }, data: { awardCaps: Object.fromEntries(Object.entries(caps).filter(([k]) => !removed.includes(k))) as Prisma.InputJsonValue } });
      }
    }
    const value = { items: out, seq: n } as unknown as Prisma.InputJsonValue;
    await tx.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value, updatedById: actor.id }, update: { value, updatedById: actor.id } });
    await audit({ actorId: actor.id, action: "nomination.awards_saved", entityType: "SiteSetting", entityId: KEY, before: before.map(({ code, name, active }) => ({ code, name, active })), after: { items: out, removed, moved } }, tx);
    return out;
  });
}
