import { z } from "zod";
import { route } from "@/lib/http";
import { deleteCriteria } from "@/server/services/periods";
import { jsonBody } from "@/lib/body";
import { requireAdmin } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";

export const POST = route(async (req) => {
  const a = await requireAdmin();
  const b = await jsonBody(req, z.object({ code: z.string().trim().min(2).max(30), name: z.string().trim().min(2).max(200), kind: z.enum(["INDIVIDUAL", "DEPARTMENT"]), description: z.string().max(1000).optional() }));
  const s = await prisma.criteriaSet.create({ data: { ...b, code: b.code.toUpperCase() } });
  await audit({ actorId: a.id, action: "criteria_set.created", entityType: "CriteriaSet", entityId: s.id, after: b });
  return { id: s.id };
});

/** Xoá bộ tiêu chí (?id=) hoặc 1 phiên bản (?version=) — chỉ khi không đợt nào đang dùng */
export const DELETE = route(async (req) => {
  const a = await requireAdmin();
  const u = new URL(req.url);
  const setId = u.searchParams.get("id") ?? undefined, versionId = u.searchParams.get("version") ?? undefined;
  const hasBody = Number(req.headers.get("content-length") ?? 0) > 0;
  const b = hasBody ? await jsonBody(req, z.object({ confirmCode: z.string().max(60).optional(), reason: z.string().max(500).optional() })) : {};
  return deleteCriteria(a, versionId ? { versionId } : { setId }, b);
});
