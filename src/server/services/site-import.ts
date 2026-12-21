/**
 * Nhập danh mục Cụm công trình + Công trình (BCH) từ file Excel "Thông tin cụm công trình"
 * (sheet có cột STT · MÃ CỤM · KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH (BCH) · MÃ CT · SỐ CÔNG TRÌNH).
 *  - Dòng "A1 KHU VỰC I…" → Khu vực mã KV1 (A1..A4 → KV1..KV4).
 *  - Dòng số La Mã + Mã cụm (CT01…) → Cụm công trình (thêm mới / cập nhật tên, khu vực theo mã cụm).
 *  - Dòng số + Mã CT → Công trình thuộc cụm; dòng "1.1, 1.2…" → hạng mục con của công trình ngay trên.
 *  - Danh sách công trình của mỗi cụm trong file THAY THẾ danh sách cũ của cụm đó. Cụm không có trong file: giữ nguyên.
 */
import { syncSiteSnapshots } from "./site-snapshots";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { fold } from "@/lib/text";
import { projectsInUse, syncSiteProjects } from "./site-projects";

type Project = { code: string; name: string; parts: string[]; row: number };
type Cluster = { code: string; name: string; declared: number | null; row: number; areaNo: number; areaName: string; projects: Project[] };
export type SiteImportPreview = {
  areas: { no: number; name: string; locationId: string | null; locationName: string | null; clusters: (Omit<Cluster, "projects" | "areaNo" | "areaName"> & { projects: Project[]; action: "create" | "update" | "same"; changes: string[] })[] }[];
  errors: string[];
  warnings: string[];
  totals: { areas: number; clusters: number; projects: number };
};

const text = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return String(v.result ?? "");
    if ("text" in v && typeof v.text === "string") return v.text;
  }
  return String(v);
};
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

async function parse(buf: Buffer) {
  const wb = new ExcelJS.Workbook();
  try { await wb.xlsx.load(buf as unknown as ArrayBuffer); } catch { throw invalid("Không đọc được file Excel (.xlsx)"); }
  // Sheet có tiêu đề cột "MÃ CỤM" và "MÃ CT"
  let ws: ExcelJS.Worksheet | undefined; let hdr = 0; const col: Record<string, number> = {};
  for (const w of wb.worksheets) {
    for (let r = 1; r <= Math.min(w.rowCount, 30) && !ws; r++) {
      const cells = Array.from(w.getRow(r).values as ExcelJS.CellValue[], (v) => fold(text(v ?? null)));
      const i = cells.findIndex((c) => c === "ma cum"), j = cells.findIndex((c) => c === "ma ct");
      if (i > 0 && j > 0) {
        ws = w; hdr = r; col.code = i; col.ct = j; col.stt = cells.findIndex((c) => c === "stt"); col.count = cells.findIndex((c) => c.startsWith("so cong trinh"));
        col.name = cells.findIndex((c) => c.includes("cum cong trinh") && c !== "ma cum");
      }
    }
    if (ws) break;
  }
  if (!ws || col.stt <= 0 || col.name <= 0) throw invalid("Không thấy bảng “Thông tin cụm công trình” (cần các cột STT · MÃ CỤM · tên · MÃ CT)");
  const clusters: Cluster[] = []; const errors: string[] = []; const warnings: string[] = [];
  let area: { no: number; name: string } | null = null; let cur: Cluster | null = null; let last: Project | null = null;
  for (let r = hdr + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const stt = clean(text(row.getCell(col.stt).value)); const code = clean(text(row.getCell(col.code).value));
    const name = clean(text(row.getCell(col.name).value)); const ct = clean(text(row.getCell(col.ct).value));
    const cnt = col.count > 0 ? Number(text(row.getCell(col.count).value)) : NaN;
    if (/^A\d+$/i.test(stt)) { area = { no: Number(stt.slice(1)), name: code || name }; cur = null; last = null; continue; }
    if (/^[IVXLC]+$/.test(stt) && code) {
      if (!area) { errors.push(`Dòng ${r}: cụm ${code} không nằm dưới khu vực nào`); continue; }
      cur = { code, name, declared: Number.isFinite(cnt) ? cnt : null, row: r, areaNo: area.no, areaName: area.name, projects: [] }; last = null;
      clusters.push(cur); continue;
    }
    if (/^\d+$/.test(stt) && name) {
      if (!cur) { errors.push(`Dòng ${r}: công trình “${name}” không nằm dưới cụm nào`); continue; }
      if (!ct) { errors.push(`Dòng ${r}: công trình “${name}” thiếu MÃ CT`); continue; }
      last = { code: ct, name, parts: [], row: r }; cur.projects.push(last); continue;
    }
    if (/^\d+\.\d+$/.test(stt) && name) { if (last) last.parts.push(name); else errors.push(`Dòng ${r}: hạng mục “${name}” không nằm dưới công trình nào`); continue; }
  }
  if (!clusters.length) throw invalid("File không có cụm công trình nào");
  const seen = new Map<string, number>(); const seenCt = new Map<string, number>();
  for (const c of clusters) {
    if (seen.has(c.code)) errors.push(`Mã cụm ${c.code} lặp (dòng ${seen.get(c.code)} và ${c.row})`); seen.set(c.code, c.row);
    if (c.declared !== null && c.declared !== c.projects.length) warnings.push(`${c.code} ${c.name}: cột “Số công trình” ghi ${c.declared}, danh sách có ${c.projects.length}`);
    for (const p of c.projects) { if (seenCt.has(p.code)) errors.push(`Mã CT ${p.code} lặp (dòng ${seenCt.get(p.code)} và ${p.row})`); seenCt.set(p.code, p.row); }
  }
  return { clusters, errors, warnings };
}

async function build(buf: Buffer): Promise<SiteImportPreview & { _clusters: Cluster[] }> {
  const { clusters, errors, warnings } = await parse(buf);
  const locs = await prisma.location.findMany({ where: { isDemo: false, type: "CLUSTER" } });
  const sites = await prisma.site.findMany({ where: { code: { in: clusters.map((c) => c.code) } }, include: { location: true, projects: { orderBy: { order: "asc" } } } });
  const others = await prisma.siteProject.findMany({ where: { code: { in: clusters.flatMap((c) => c.projects.map((p) => p.code)) } }, include: { site: true } });
  const allCodes = new Set(clusters.flatMap((c) => c.projects.map((x) => x.code)));
  const busyList = (await Promise.all(sites.map(async (s) => (await projectsInUse(prisma, s.id, [])).map((b) => ({ ...b, site: s.id }))))).flat();
  const areaNos = [...new Set(clusters.map((c) => c.areaNo))];
  const areas: SiteImportPreview["areas"] = areaNos.map((no) => {
    const first = clusters.find((c) => c.areaNo === no)!;
    const loc = locs.find((l) => l.code.toUpperCase() === `KV${no}`);
    if (!loc) errors.push(`Khu vực “${first.areaName}”: chưa có Khu vực mã KV${no} trong Tổ chức — thêm ở thẻ “Văn phòng / Khu vực” trước`);
    return {
      no, name: first.areaName, locationId: loc?.id ?? null, locationName: loc ? `${loc.name} (${loc.code})` : null,
      clusters: clusters.filter((c) => c.areaNo === no).map((c) => {
        const s = sites.find((x) => x.code === c.code);
        if (s?.isDemo) errors.push(`Mã cụm ${c.code} đang là dữ liệu mô phỏng — đổi mã hoặc xoá dữ liệu mô phỏng trước`);
        for (const p of c.projects) { const o = others.find((x) => x.code === p.code && x.site.code !== c.code); if (o) warnings.push(`Mã CT ${p.code} đang thuộc cụm ${o.site.code} → chuyển sang ${c.code}`); }
        const changes: string[] = [];
        if (s) {
          // Công trình bị bỏ khỏi danh sách mà còn người đang làm việc → lỗi (chuyển người trước)
          busyList.filter((b) => b.site === s.id && !allCodes.has(b.code)).forEach((b) => errors.push(`${c.code}: công trình ${b.code} ${b.name} không còn trong file nhưng còn ${b.people} người đang làm việc — chuyển người trước`));
          if (s.name !== c.name) changes.push(`tên: ${s.name} → ${c.name}`);
          if (loc && s.locationId !== loc.id) changes.push(`khu vực: ${s.location.name} → ${loc.name}`);
          if (!s.active) changes.push("dùng lại (đang ngừng)");
          const a = s.projects.map((p) => `${p.code}|${p.name}|${p.parts ?? ""}`).join("\n"), b = c.projects.map((p) => `${p.code}|${p.name}|${p.parts.join("; ")}`).join("\n");
          if (a !== b) changes.push(`công trình: ${s.projects.length} → ${c.projects.length}`);
        }
        const rest = { code: c.code, name: c.name, declared: c.declared, row: c.row, projects: c.projects };
        return { ...rest, action: !s ? "create" : changes.length ? "update" : "same", changes };
      }),
    };
  });
  return { areas, errors, warnings, totals: { areas: areas.length, clusters: clusters.length, projects: clusters.reduce((s, c) => s + c.projects.length, 0) }, _clusters: clusters };
}

export async function previewSiteImport(admin: Actor, buf: Buffer): Promise<SiteImportPreview> {
  assertAdmin(admin);
  const p = await build(buf);
  return { areas: p.areas, errors: p.errors, warnings: p.warnings, totals: p.totals };
}

export async function commitSiteImport(admin: Actor, buf: Buffer, fileName: string) {
  assertAdmin(admin);
  const p = await build(buf);
  if (p.errors.length) throw invalid(`File còn ${p.errors.length} lỗi — xem trước để sửa: ${p.errors[0]}`);
  const loc = new Map(p.areas.map((a) => [a.no, a.locationId!]));
  const stats = { created: 0, updated: 0, same: 0, projects: p.totals.projects };
  await prisma.$transaction(async (tx) => {
    for (const a of p.areas) for (const c of a.clusters) {
      if (c.action === "same") { stats.same++; continue; }
      const site = await tx.site.upsert({ where: { code: c.code }, create: { code: c.code, name: c.name, locationId: loc.get(a.no)!, active: true }, update: { name: c.name, locationId: loc.get(a.no)!, active: true } });
      if (c.action === "create") stats.created++; else stats.updated++;
      await tx.user.updateMany({ where: { siteId: site.id, locationId: { not: site.locationId } }, data: { locationId: site.locationId } });
      await syncSiteProjects(tx, site, c.projects.map((x) => ({ code: x.code, name: x.name, parts: x.parts.length ? x.parts.join("; ") : null })), p._clusters.flatMap((k) => k.projects.map((x) => x.code)));
      if (c.action !== "create") await syncSiteSnapshots(tx, { siteIds: [site.id] });
    }
  }, { timeout: 60_000 });
  await audit({ actorId: admin.id, action: "org.sites_imported", entityType: "Site", entityId: null, after: { file: fileName, ...stats, clusters: p.totals.clusters } });
  return stats;
}
