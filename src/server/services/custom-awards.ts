/** GIẢI THƯỞNG BỔ SUNG của đợt (ngoài 4 giải chính): quản trị (mục Đợt xét) thêm / sửa / xoá; hiện ở Tổng quan */
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid, notFound } from "@/lib/errors";
import type { Actor } from "@/lib/auth";

export const customAwardSchema = z.object({
  name: z.string().trim().min(1, "Nhập tên giải thưởng").max(150),
  kind: z.enum(["TAP_THE", "CA_NHAN"]),
  description: z.string().trim().max(1000, "Mô tả tối đa 1000 ký tự").optional().default(""),
  criteria: z.array(z.object({ code: z.string().trim().max(20).optional().default(""), name: z.string().trim().min(1, "Nhập tên tiêu chí").max(300), max: z.number().min(0).max(1000).nullable().optional() })).max(30),
});
export type CustomAwardInput = z.infer<typeof customAwardSchema>;
export type CustomAward = { id: string; name: string; kind: "TAP_THE" | "CA_NHAN"; description: string; criteria: { code: string; name: string; max: number | null }[] };

const norm = (d: CustomAwardInput) => ({ ...d, description: d.description || null, criteria: d.criteria.map((c, i) => ({ code: c.code || `TC ${String(i + 1).padStart(2, "0")}`, name: c.name, max: c.max ?? null })) });

export async function listCustomAwards(periodId: string): Promise<CustomAward[]> {
  const rows = await prisma.customAward.findMany({ where: { periodId }, orderBy: [{ order: "asc" }, { createdAt: "asc" }] });
  return rows.map((r) => ({ id: r.id, name: r.name, kind: r.kind as CustomAward["kind"], description: r.description ?? "", criteria: (r.criteria ?? []) as CustomAward["criteria"] }));
}

export async function saveCustomAward(actor: Actor, periodId: string, id: string | null, input: unknown) {
  if (!(await prisma.period.findUnique({ where: { id: periodId }, select: { id: true } }))) throw notFound("Đợt xét không tồn tại");
  const ok = customAwardSchema.safeParse(input);
  if (!ok.success) throw invalid(ok.error.issues[0]?.message ?? "Dữ liệu giải thưởng chưa hợp lệ");
  const d = norm(ok.data);
  const r = id
    ? await prisma.customAward.update({ where: { id, periodId }, data: d })
    : await prisma.customAward.create({ data: { ...d, periodId, order: await prisma.customAward.count({ where: { periodId } }) } });
  await audit({ actorId: actor.id, action: id ? "award.custom_updated" : "award.custom_created", entityType: "CustomAward", entityId: r.id, after: d });
  return { id: r.id };
}

export async function deleteCustomAward(actor: Actor, periodId: string, id: string) {
  const r = await prisma.customAward.findFirst({ where: { id, periodId } });
  if (!r) throw notFound();
  await prisma.customAward.delete({ where: { id } });
  await audit({ actorId: actor.id, action: "award.custom_deleted", entityType: "CustomAward", entityId: id, before: { name: r.name } });
  return { ok: true };
}
