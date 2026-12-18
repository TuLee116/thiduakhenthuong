/**
 * DANH HIỆU ĐỀ XUẤT KHEN THƯỞNG (cột "Nội dung khen thưởng" của BTH) — quản trị / BKS sửa được.
 *  - 3 danh hiệu gốc XS / TOT / KHAC: đổi tên, tên ngắn, ẩn được nhưng không xóa (gắn với trần suất của BKS).
 *  - Danh hiệu thêm mới (mã D1, D2…): không có trần suất riêng, chỉ tính vào trần số người.
 *  - Danh hiệu đã có người được đề xuất: chỉ ẩn được (không xóa) — đề xuất cũ vẫn hiện đúng tên.
 *  - Ẩn = không chọn mới được; người đang giữ danh hiệu đó vẫn giữ nguyên.
 * Lưu ở SiteSetting key "nomination-awards" (dùng chung mọi đợt).
 */
import { cache } from "react";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { forbidden, invalid } from "@/lib/errors";
import { canAdmin, type Actor } from "@/lib/auth";
import { isLevel2 } from "@/lib/levels";

const KEY = "nomination-awards";
export const BASE_AWARDS = ["XS", "TOT", "KHAC"] as const;
export type AwardTitle = { code: string; name: string; short: string; needsText: boolean; active: boolean; base: boolean };

const DEFAULTS: AwardTitle[] = [
  { code: "XS", name: "Hoàn thành xuất sắc nhiệm vụ", short: "Xuất sắc", needsText: false, active: true, base: true },
  { code: "TOT", name: "Hoàn thành tốt nhiệm vụ", short: "Tốt", needsText: false, active: true, base: true },
  { code: "KHAC", name: "Khác", short: "Khác", needsText: true, active: true, base: true },
];

const itemSchema = z.object({
  code: z.string().trim().max(10).optional().default(""),
  name: z.string().trim().min(1, "Tên danh hiệu không được để trống").max(150),
  short: z.string().trim().max(30).optional().default(""),
  needsText: z.boolean().optional().default(false),
  active: z.boolean().optional().default(true),
});
export const awardTitlesSchema = z.array(itemSchema).min(1).max(30);

/** Ghép danh sách đã lưu với 3 danh hiệu gốc (luôn có mặt) */
function normalize(raw: unknown): AwardTitle[] {
  const p = awardTitlesSchema.safeParse(raw);
  const list = p.success ? p.data : [];
  const out: AwardTitle[] = [];
  for (const x of list) {
    const base = (BASE_AWARDS as readonly string[]).includes(x.code);
    if (!x.code || out.some((y) => y.code === x.code)) continue;
    out.push({ code: x.code, name: x.name, short: x.short || x.name, needsText: x.needsText, active: x.active, base });
  }
  for (const d of DEFAULTS) if (!out.some((y) => y.code === d.code)) out.push(d);
  return out;
}

/** Danh sách danh hiệu (theo thứ tự hiển thị), gồm cả danh hiệu đang ẩn */
export const awardTitles = cache(async (): Promise<AwardTitle[]> => {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  return normalize(row?.value ?? null);
});

export const awardName = (list: AwardTitle[], code: string) => list.find((x) => x.code === code)?.name ?? code;

export const canEditAwards = (a: Actor) => isLevel2(a) || canAdmin(a, "dot-xet");

/** Số đề xuất đang dùng từng danh hiệu (để chặn xóa) */
export async function awardUsage() {
  const rows = await prisma.nomination.groupBy({ by: ["award"], _count: true });
  return Object.fromEntries(rows.map((r) => [r.award, r._count])) as Record<string, number>;
}

/** Lưu danh sách danh hiệu: giữ thứ tự gửi lên; mã mới tự cấp D1, D2…; không xóa danh hiệu gốc / đang dùng */
export async function saveAwardTitles(actor: Actor, input: unknown) {
  if (!canEditAwards(actor)) throw forbidden();
  const list = awardTitlesSchema.parse(input);
  const before = await awardTitles();
  const used = await awardUsage();
  const known = new Set(before.map((x) => x.code));
  let n = Math.max(0, ...before.map((x) => (/^D(\d+)$/.exec(x.code)?.[1] ? Number(/^D(\d+)$/.exec(x.code)![1]) : 0)));
  const out: AwardTitle[] = [];
  for (const x of list) {
    let code = x.code;
    if (code && !known.has(code)) throw invalid(`Mã danh hiệu “${code}” không tồn tại`);
    if (!code) code = `D${++n}`;
    if (out.some((y) => y.code === code)) throw invalid(`Trùng mã danh hiệu “${code}”`);
    if (out.some((y) => y.name.toLowerCase() === x.name.toLowerCase())) throw invalid(`Trùng tên danh hiệu “${x.name}”`);
    out.push({ code, name: x.name, short: x.short || x.name, needsText: x.needsText, active: x.active, base: (BASE_AWARDS as readonly string[]).includes(code) });
  }
  for (const b of before) {
    if (out.some((y) => y.code === b.code)) continue;
    if (b.base) throw invalid(`Không xóa được danh hiệu gốc “${b.name}” — chỉ ẩn được`);
    if (used[b.code]) throw invalid(`“${b.name}” đang có ${used[b.code]} người được đề xuất — chỉ ẩn được, không xóa`);
  }
  if (!out.some((x) => x.active)) throw invalid("Cần ít nhất 1 danh hiệu đang dùng");
  const value = out.map(({ code, name, short, needsText, active }) => ({ code, name, short, needsText, active }));
  await prisma.siteSetting.upsert({ where: { key: KEY }, create: { key: KEY, value, updatedById: actor.id }, update: { value, updatedById: actor.id } });
  await audit({ actorId: actor.id, action: "nomination.awards_saved", entityType: "SiteSetting", entityId: KEY, before: before.map(({ code, name, active }) => ({ code, name, active })), after: value });
  return out;
}
