import { route } from "@/lib/http";
import { requireAdmin } from "@/lib/auth";
import { buildTemplate } from "@/server/services/importExcel";

export const GET = route(async () => {
  await requireAdmin();
  const buf = await buildTemplate();
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="mau-nhap-cbnv.xlsx"',
    },
  });
});
