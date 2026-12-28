import { route } from "@/lib/http";
import { attachment } from "@/lib/download";
import { requireActor } from "@/lib/auth";
import { readPdf } from "@/server/services/attachments";

/** Xem (mở trong trình duyệt) hoặc tải bản in PDF: ?tai=1 — kiểm tra quyền xem phiếu / BTH mỗi lần */
export const GET = route<{ id: string }>(async (req, { id }) => {
  const f = await readPdf(await requireActor(), id);
  const cd = attachment(f.fileName);
  return new Response(new Uint8Array(f.data), {
    headers: { "Content-Type": "application/pdf", "Content-Length": String(f.size), "Cache-Control": "private, no-store", "Content-Disposition": new URL(req.url).searchParams.has("tai") ? cd : cd.replace(/^attachment/, "inline") },
  });
});
