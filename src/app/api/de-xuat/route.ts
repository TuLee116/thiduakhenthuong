import { z } from "zod";
import { route } from "@/lib/http";
import { jsonBody } from "@/lib/body";
import { requireActor } from "@/lib/auth";
import { proposeBch, withdrawBch } from "@/server/services/proposals";

/** Đại diện cụm đề xuất 1 người → tạo phiếu KPI cá nhân theo chức danh */
export const POST = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ periodId: z.string().min(1), userId: z.string().min(1) }));
  return proposeBch(a, b.periodId, b.userId);
});

/** Bỏ đề xuất (phiếu còn nháp, chưa nhập) */
export const DELETE = route(async (req) => {
  const a = await requireActor();
  const b = await jsonBody(req, z.object({ sheetId: z.string().min(1) }));
  await withdrawBch(a, b.sheetId);
  return { ok: true };
});
