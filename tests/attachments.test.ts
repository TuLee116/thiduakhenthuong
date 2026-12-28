import { createHash } from "crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { bthRef, readPdf, uploadPdf } from "@/server/services/attachments";
import { actorOf, buildFixture, expectCode, pdfBuf } from "./helpers";

let f: Awaited<ReturnType<typeof buildFixture>>;
beforeEach(async () => { f = await buildFixture(); });

describe("Bản in PDF đính kèm trước khi gửi BKS", () => {
  it("lưu trong CSDL đúng từng byte (cả tệp lớn); thay tệp giữ tối đa 2 bản cũ; chỉ người lập đính kèm; người ngoài không xem", async () => {
    await prisma.nominationList.create({ data: { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, proposerId: f.cht.id } });
    const ref = bthRef(f.period.id, f.cht.id);
    const cht = await actorOf(f.cht), other = await actorOf(f.tpB), bks = await actorOf(f.viewer);
    const big = Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(9 * 1024 * 1024, 0).map((_, i) => (i * 31) % 256), Buffer.from("\n%%EOF\n")]);
    const a = await uploadPdf(cht, "BTH_SITE", ref, "../Bản in\u0000 cụm Bà Nà.PDF", big);
    expect(a.fileName).toBe(".. Bản in cụm Bà Nà.pdf");
    const got = await readPdf(bks, a.id);
    expect(createHash("sha256").update(got.data).digest("hex")).toBe(createHash("sha256").update(big).digest("hex"));
    await expectCode(uploadPdf(other, "BTH_SITE", ref, "x.pdf", pdfBuf()), "FORBIDDEN");
    await expectCode(uploadPdf(bks, "BTH_SITE", ref, "x.pdf", pdfBuf()), "FORBIDDEN");
    await expectCode(readPdf(other, a.id), "FORBIDDEN");
    for (let i = 0; i < 4; i++) await uploadPdf(cht, "BTH_SITE", ref, `v${i}.pdf`, pdfBuf(`v${i}`));
    const rows = await prisma.attachment.findMany({ where: { refId: ref }, orderBy: { createdAt: "desc" }, select: { fileName: true, replacedAt: true } });
    expect(rows.map((r) => [r.fileName, r.replacedAt === null])).toEqual([["v3.pdf", true], ["v2.pdf", false], ["v1.pdf", false]]);
    // Đã gửi BKS → không thay được
    await prisma.nominationList.updateMany({ data: { status: "SUBMITTED" } });
    await expectCode(uploadPdf(cht, "BTH_SITE", ref, "x.pdf", pdfBuf()), "FORBIDDEN");
  });

  it("từ chối tệp không phải PDF, PDF tải dở, tệp quá lớn", async () => {
    await prisma.nominationList.create({ data: { periodId: f.period.id, unitType: "SITE", unitId: f.site.id, proposerId: f.cht.id } });
    const up = async (b: Buffer) => uploadPdf(await actorOf(f.cht), "BTH_SITE", bthRef(f.period.id, f.cht.id), "a.pdf", b);
    await expect(up(Buffer.from("<html>giả pdf</html>"))).rejects.toThrow(/không phải PDF/);
    await expect(up(Buffer.from("%PDF-1.4 cụt"))).rejects.toThrow(/tải chưa đủ/);
    await expect(up(Buffer.concat([Buffer.from("%PDF-"), Buffer.alloc(15 * 1024 * 1024)]))).rejects.toThrow(/tối đa 15 MB/);
    expect(await prisma.attachment.count()).toBe(0);
  });
});
