/**
 * Nhập danh mục Cụm công trình + Công trình (BCH) từ file Excel "Thông tin cụm công trình"
 * (sheet có cột STT · MÃ CỤM · KHU VỰC / CỤM CÔNG TRÌNH / CÔNG TRÌNH (BCH) · MÃ CT · SỐ CÔNG TRÌNH).
 *  - Dòng "A1 KHU VỰC I…" → Khu vực mã KV1 (A1..A4 → KV1..KV4).
 *  - Dòng số La Mã + Mã cụm (CT01…) → Cụm công trình (thêm mới / cập nhật tên, khu vực theo mã cụm).
 *  - Dòng số + Mã CT → Công trình thuộc cụm; dòng "1.1, 1.2…" → hạng mục con của công trình ngay trên.
 *  - Danh sách công trình của mỗi cụm trong file THAY THẾ danh sách cũ của cụm đó. Cụm không có trong file: giữ nguyên.
 * Dạng file KPI cụm (sheet "4. Thông tin cụm công trình" của KPI_xx_cum_CT_BCH_V…, không có cột MÃ CT):
 *  - Dòng số La Mã + "KHU VỰC N…" (ở cột MÃ CỤM) → Khu vực KVN · dòng số + MÃ CỤM → Cụm · dòng "1.1, 1.2…" → Công trình.
 *  - Công trình khớp công trình đã có theo TÊN (giữ mã cũ, người đang làm việc đi theo); chưa có → mã tự đặt <MÃ CỤM>-01…
 *  - Cụm khớp theo mã, không có thì theo tên (đổi mã theo file).
 *  - Tuỳ chọn "ngừng dùng cụm không có trong file" (gộp / tách cụm): công trình chuyển sang cụm mới cùng người làm việc;
 *    người chưa gắn công trình chuyển sang cụm nhận phần lớn công trình; phiếu KPI cụm còn trống bị xoá (có số liệu: chỉ xoá khi chọn
 *    "xoá cả phiếu đã có số liệu"); đại diện cụm ngừng dùng bị bỏ. Chọn từng cụm để ngừng dùng.
 */
import { syncSiteSnapshots } from "./site-snapshots";
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { invalid } from "@/lib/errors";
import { assertAdmin, type Actor } from "@/lib/auth";
import { fold } from "@/lib/text";
import { projectsInUse, syncSiteProjects } from "./site-projects";
import { syncBchParts } from "./bch-parts";
import { PeriodStatus } from "@prisma/client";

type Project = { code: string; name: string; parts: string[]; row: number; /** mã cũ khớp theo tên (dạng file KPI) */ matched?: "exact" | "loose" | "new"; from?: string };
type Cluster = { code: string; name: string; declared: number | null; row: number; areaNo: number; areaName: string; projects: Project[] };
export type SiteImportPreview = {
  layout: "ct" | "kpi";
  /** Cụm đang dùng không có trong file — ngừng dùng các cụm được chọn (selected) */
  retired: { code: string; name: string; projects: number; people: number; sheets: number; dataSheets: number; /** cụm nhận phần lớn công trình — người chưa gắn công trình chuyển sang đây */ main: string | null; selected: boolean }[];
  retire: boolean;
  dropData: boolean;
  areas: { no: number; name: string; locationId: string | null; locationName: string | null; clusters: (Omit<Cluster, "projects" | "areaNo" | "areaName"> & { projects: Project[]; action: "create" | "update" | "same"; changes: string[]; renameFrom?: string })[] }[];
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
  // Ưu tiên sheet tên "Thông tin cụm…" (file KPI còn sheet Dashboard / Tổng hợp cũng có cột MÃ CỤM)
  const sheets = [...wb.worksheets].sort((x, y) => Number(fold(y.name).includes("thong tin cum")) - Number(fold(x.name).includes("thong tin cum")));
  for (const w of sheets) {
    for (let r = 1; r <= Math.min(w.rowCount, 30) && !ws; r++) {
      const cells = Array.from(w.getRow(r).values as ExcelJS.CellValue[], (v) => fold(text(v ?? null)));
      const i = cells.findIndex((c) => c === "ma cum"), j = cells.findIndex((c) => c === "ma ct");
      const st = cells.findIndex((c) => c === "stt"), nm = cells.findIndex((c) => c.includes("cum cong trinh") && c !== "ma cum");
      if (i > 0 && st > 0 && nm > 0) { // cùng dòng tiêu đề: STT · MÃ CỤM · tên (bỏ qua bảng khác có cột MÃ CỤM, vd. Dashboard)
        ws = w; hdr = r; col.code = i; col.ct = j; col.stt = st; col.count = cells.findIndex((c) => c.startsWith("so cong trinh")); col.name = nm;
      }
    }
    if (ws) break;
  }
  if (!ws || col.stt <= 0 || col.name <= 0) throw invalid("Không thấy bảng “Thông tin cụm công trình” (cần các cột STT · MÃ CỤM · tên cụm / công trình)");
  const layout: "ct" | "kpi" = col.ct > 0 ? "ct" : "kpi";
  const clusters: Cluster[] = []; const errors: string[] = []; const warnings: string[] = [];
  let area: { no: number; name: string } | null = null; let cur: Cluster | null = null; let last: Project | null = null;
  for (let r = hdr + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const stt = clean(text(row.getCell(col.stt).value)); const code = clean(text(row.getCell(col.code).value));
    const name = clean(text(row.getCell(col.name).value)); const ct = layout === "ct" ? clean(text(row.getCell(col.ct).value)) : "";
    const cnt = col.count > 0 ? Number(text(row.getCell(col.count).value)) : NaN;
    if (layout === "kpi") {
      if (/^TỔNG/i.test(stt)) break;
      if (/^[IVXLC]+$/.test(stt)) { area = { no: roman(stt), name: code || name }; cur = null; continue; }
      if (/^\d+$/.test(stt) && code) {
        if (!area) { errors.push(`Dòng ${r}: cụm ${code} không nằm dưới khu vực nào`); continue; }
        cur = { code, name, declared: Number.isFinite(cnt) ? cnt : null, row: r, areaNo: area.no, areaName: area.name, projects: [] };
        clusters.push(cur); continue;
      }
      if (/^\d+\.\d+$/.test(stt) && name) {
        if (!cur) { errors.push(`Dòng ${r}: công trình “${name}” không nằm dưới cụm nào`); continue; }
        cur.projects.push({ code: "", name, parts: [], row: r }); continue;
      }
      continue;
    }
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
    for (const p of c.projects) { if (!p.code) continue; if (seenCt.has(p.code)) errors.push(`Mã CT ${p.code} lặp (dòng ${seenCt.get(p.code)} và ${p.row})`); seenCt.set(p.code, p.row); }
  }
  return { clusters, errors, warnings, layout };
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function roman(s: string) { let n = 0; for (let i = 0; i < s.length; i++) { const v = ROMAN[s[i]], nx = ROMAN[s[i + 1]] ?? 0; n += v < nx ? -v : v; } return n; }
/** Khoá so tên công trình: bỏ dấu, ký tự đặc biệt · loose: bỏ thêm năm cuối tên (“… - 2025”) */
const key = (s: string) => fold(s).replace(/[^a-z0-9]+/g, " ").trim();
const loose = (s: string) => key(s).replace(/\s*(19|20)\d{2}$/, "").trim();

/** Dạng file KPI: gán mã cho công trình — khớp công trình đã có theo tên (giữ mã), chưa có → <MÃ CỤM>-01… */
function resolveCodes(clusters: Cluster[], existing: { code: string; name: string; site: { code: string } }[], warnings: string[]) {
  const used = new Set<string>();
  const exact = new Map<string, typeof existing>(), lo = new Map<string, typeof existing>();
  for (const e of existing) { exact.set(key(e.name), [...(exact.get(key(e.name)) ?? []), e]); lo.set(loose(e.name), [...(lo.get(loose(e.name)) ?? []), e]); }
  const pick = (m: Map<string, typeof existing>, k: string) => { const c = (m.get(k) ?? []).filter((e) => !used.has(e.code)); return c.length === 1 ? c[0] : null; };
  const all = clusters.flatMap((c) => c.projects.map((p) => ({ c, p })));
  // Vòng 1: khớp đúng tên; vòng 2: khớp bỏ năm (chỉ khi duy nhất)
  for (const { p } of all) { const e = pick(exact, key(p.name)); if (e) { p.code = e.code; p.matched = "exact"; p.from = e.site.code; used.add(e.code); } }
  for (const { p } of all.filter((x) => !x.p.code)) {
    const e = pick(lo, loose(p.name));
    if (e) { p.code = e.code; p.matched = "loose"; p.from = e.site.code; used.add(e.code); warnings.push(`Công trình “${p.name}” khớp gần đúng với “${e.name}” (mã ${e.code}) — giữ mã cũ`); }
  }
  const taken = new Set([...existing.map((e) => e.code), ...used]);
  for (const { c, p } of all.filter((x) => !x.p.code)) {
    let i = 1; let code = "";
    do code = `${c.code}-${String(i++).padStart(2, "0")}`; while (taken.has(code));
    taken.add(code); p.code = code; p.matched = "new";
  }
}

type Built = SiteImportPreview & { _clusters: Cluster[]; _rename: Map<string, string>; _retired: { id: string; code: string; dropSheets: string[]; main: string | null }[] };
/** Ngừng dùng cụm không có trong file: "all" = mọi cụm · danh sách mã = chỉ các cụm đó · dropData = xoá cả phiếu KPI cụm đã có số liệu */
export type RetireOpt = { codes: string[] | "all"; dropData?: boolean };
const NO_RETIRE: RetireOpt = { codes: [] };

async function build(buf: Buffer, opt: RetireOpt): Promise<Built> {
  const { clusters, errors, warnings, layout } = await parse(buf);
  const locs = await prisma.location.findMany({ where: { isDemo: false, type: "CLUSTER" } });
  const live = await prisma.site.findMany({ where: { isDemo: false }, include: { location: true, projects: { orderBy: { order: "asc" } } } });
  // Cụm: khớp theo mã; không có thì theo tên (đổi mã theo file)
  const fileCodes = new Set(clusters.map((c) => c.code));
  const rename = new Map<string, string>(); // mã file → mã cũ
  for (const c of clusters) {
    if (live.some((x) => x.code === c.code)) continue;
    const byName = live.filter((x) => !fileCodes.has(x.code) && ![...rename.values()].includes(x.code) && key(x.name) === key(c.name));
    if (byName.length === 1) { rename.set(c.code, byName[0].code); warnings.push(`Cụm “${c.name}”: mã trên hệ thống ${byName[0].code} → đổi thành ${c.code}`); }
  }
  const siteOf = (code: string) => live.find((x) => x.code === (rename.get(code) ?? code));
  const demo = await prisma.site.findMany({ where: { isDemo: true, code: { in: [...fileCodes] } }, select: { code: true } });
  demo.forEach((d) => errors.push(`Mã cụm ${d.code} đang là dữ liệu mô phỏng — đổi mã hoặc xoá dữ liệu mô phỏng trước`));
  if (layout === "kpi") resolveCodes(clusters, live.flatMap((x) => x.projects.map((p) => ({ code: p.code, name: p.name, site: { code: x.code } }))), warnings);
  const allCodes = new Set(clusters.flatMap((c) => c.projects.map((x) => x.code)));
  const target = new Map(clusters.flatMap((c) => c.projects.map((x) => [x.code, c.code] as const))); // mã CT → mã cụm (file)
  const others = await prisma.siteProject.findMany({ where: { code: { in: [...allCodes] } }, include: { site: true } });
  const inFile = live.filter((x) => clusters.some((c) => siteOf(c.code)?.id === x.id));
  const busyList = (await Promise.all(inFile.map(async (s) => (await projectsInUse(prisma, s.id, [])).map((b) => ({ ...b, site: s.id }))))).flat();

  // Cụm không có trong file (đang dùng): ngừng dùng nếu chọn
  const retiredSites = live.filter((x) => x.active && !inFile.some((y) => y.id === x.id));
  const retired: Built["retired"] = []; const _retired: Built["_retired"] = [];
  for (const x of retiredSites) {
    const people = await prisma.user.findMany({ where: { siteId: x.id, active: true, deletedAt: null }, select: { id: true, fullName: true, projects: { select: { code: true } } } });
    const sheets = await prisma.siteKpiSheet.findMany({ where: { siteId: x.id, period: { status: { not: PeriodStatus.PUBLISHED } } }, select: { id: true, status: true, target: true, _count: { select: { entries: true } }, period: { select: { name: true } } } });
    const busy = sheets.filter((h) => h._count.entries > 0 || h.status !== "DRAFT");
    // Cụm nhận phần lớn công trình của cụm này (bằng nhau → cụm đứng trước trong file)
    const recv = new Map<string, number>();
    x.projects.forEach((pr) => { const t = target.get(pr.code); if (t) recv.set(t, (recv.get(t) ?? 0) + 1); });
    const main = [...recv].sort((a, b) => b[1] - a[1] || clusters.findIndex((c) => c.code === a[0]) - clusters.findIndex((c) => c.code === b[0]))[0]?.[0] ?? null;
    const selected = opt.codes === "all" || opt.codes.includes(x.code);
    retired.push({ code: x.code, name: x.name, projects: x.projects.length, people: people.length, sheets: sheets.length, dataSheets: busy.length, main, selected });
    if (!selected) continue;
    // Công trình còn lại (không có trong file) mà còn người → chặn
    (await projectsInUse(prisma, x.id, [...allCodes])).forEach((b) => errors.push(`${x.code} (ngừng dùng): công trình ${b.code} ${b.name} không có trong file nhưng còn ${b.people} người đang làm việc — chuyển người trước`));
    // Người chưa gắn công trình nào trong file → chuyển sang cụm nhận chính; cụm không có công trình nào trong file → không biết chuyển đi đâu
    const lost = people.filter((u) => !u.projects.some((p) => target.has(p.code)));
    if (lost.length && main) warnings.push(`${x.code} → ${main}: ${lost.length} người chưa gắn công trình chuyển sang cụm ${main} (cụm nhận phần lớn công trình) — sửa lại từng người nếu cần`);
    else if (lost.length) errors.push(`${x.code} (ngừng dùng): không có công trình nào trong file, còn ${lost.length} người (${lost.slice(0, 3).map((u) => u.fullName).join(", ")}${lost.length > 3 ? "…" : ""}) — bỏ chọn cụm này hoặc chuyển người trước`);
    if (busy.length && !opt.dropData) busy.forEach((h) => errors.push(`${x.code} (ngừng dùng): phiếu KPI cụm của ${h.period.name} đã có số liệu — dữ liệu thử thì “Xóa dữ liệu thử” (Quản trị → Đợt xét → Số liệu), hoặc chọn “Xoá cả phiếu đã có số liệu”`));
    if (busy.length && opt.dropData) warnings.push(`${x.code} ${x.name}: XOÁ ${busy.length} phiếu KPI cụm ĐÃ CÓ SỐ LIỆU (không khôi phục được)`);
    const empty = sheets.filter((h) => !busy.includes(h));
    if (empty.length) warnings.push(`${x.code} ${x.name}: ngừng dùng — xoá ${empty.length} phiếu KPI cụm còn trống${empty.some((h) => h.target) ? " (có Thông tin cụm BKS đã nhập)" : ""}`);
    const reps = await prisma.unitRep.count({ where: { unit: "SITE", unitId: x.id } });
    if (reps) warnings.push(`${x.code} ${x.name}: bỏ ${reps} đại diện cụm — kiểm tra đại diện của cụm mới`);
    _retired.push({ id: x.id, code: x.code, dropSheets: [...empty, ...(opt.dropData ? busy : [])].map((h) => h.id), main });
  }

  const areaNos = [...new Set(clusters.map((c) => c.areaNo))];
  const areas: SiteImportPreview["areas"] = areaNos.map((no) => {
    const first = clusters.find((c) => c.areaNo === no)!;
    const loc = locs.find((l) => l.code.toUpperCase() === `KV${no}`);
    if (!loc) errors.push(`Khu vực “${first.areaName}”: chưa có Khu vực mã KV${no} trong Tổ chức — thêm ở thẻ “Văn phòng / Khu vực” trước`);
    return {
      no, name: first.areaName, locationId: loc?.id ?? null, locationName: loc ? `${loc.name} (${loc.code})` : null,
      clusters: clusters.filter((c) => c.areaNo === no).map((c) => {
        const s = siteOf(c.code);
        for (const p of c.projects) { const o = others.find((x) => x.code === p.code && x.site.code !== (rename.get(c.code) ?? c.code)); if (o) warnings.push(`Công trình ${p.code} ${p.name}: chuyển từ cụm ${o.site.code} sang ${c.code}`); }
        const changes: string[] = [];
        if (s) {
          // Công trình bị bỏ khỏi danh sách mà còn người đang làm việc → lỗi (chuyển người trước)
          busyList.filter((b) => b.site === s.id && !allCodes.has(b.code)).forEach((b) => errors.push(`${c.code}: công trình ${b.code} ${b.name} không còn trong file nhưng còn ${b.people} người đang làm việc — chuyển người trước`));
          if (s.code !== c.code) changes.push(`mã: ${s.code} → ${c.code}`);
          if (s.name !== c.name) changes.push(`tên: ${s.name} → ${c.name}`);
          if (loc && s.locationId !== loc.id) changes.push(`khu vực: ${s.location.name} → ${loc.name}`);
          if (!s.active) changes.push("dùng lại (đang ngừng)");
          const a = s.projects.map((p) => `${p.code}|${p.name}|${p.parts ?? ""}`).join("\n"), b = c.projects.map((p) => `${p.code}|${p.name}|${p.parts.join("; ")}`).join("\n");
          if (a !== b) changes.push(`công trình: ${s.projects.length} → ${c.projects.length}`);
        }
        const rest = { code: c.code, name: c.name, declared: c.declared, row: c.row, projects: c.projects, ...(rename.has(c.code) ? { renameFrom: rename.get(c.code) } : {}) };
        return { ...rest, action: !s ? "create" : changes.length ? "update" : "same", changes };
      }),
    };
  });
  return { layout, retired, retire: _retired.length > 0, dropData: !!opt.dropData, areas, errors, warnings, totals: { areas: areas.length, clusters: clusters.length, projects: clusters.reduce((s, c) => s + c.projects.length, 0) }, _clusters: clusters, _rename: rename, _retired };
}

export async function previewSiteImport(admin: Actor, buf: Buffer, opt: RetireOpt = NO_RETIRE): Promise<SiteImportPreview> {
  assertAdmin(admin);
  const p = await build(buf, opt);
  return { layout: p.layout, retired: p.retired, retire: p.retire, dropData: p.dropData, areas: p.areas, errors: p.errors, warnings: p.warnings, totals: p.totals };
}

export async function commitSiteImport(admin: Actor, buf: Buffer, fileName: string, opt: RetireOpt = NO_RETIRE) {
  assertAdmin(admin);
  const p = await build(buf, opt);
  if (p.errors.length) throw invalid(`File còn ${p.errors.length} lỗi — xem trước để sửa: ${p.errors[0]}`);
  const loc = new Map(p.areas.map((a) => [a.no, a.locationId!]));
  const stats = { created: 0, updated: 0, same: 0, projects: p.totals.projects, retired: p._retired.length };
  const allCodes = p._clusters.flatMap((k) => k.projects.map((x) => x.code));
  await prisma.$transaction(async (tx) => {
    // 1. Đổi mã cụm khớp theo tên
    for (const [code, old] of p._rename) await tx.site.update({ where: { code: old }, data: { code } });
    // 2. Cụm: thêm / cập nhật
    const sites = new Map<string, { id: string; locationId: string }>();
    for (const a of p.areas) for (const c of a.clusters) {
      const site = c.action === "same"
        ? await tx.site.findUniqueOrThrow({ where: { code: c.code }, select: { id: true, locationId: true } })
        : await tx.site.upsert({ where: { code: c.code }, create: { code: c.code, name: c.name, locationId: loc.get(a.no)!, active: true }, update: { name: c.name, locationId: loc.get(a.no)!, active: true } });
      sites.set(c.code, site);
      if (c.action === "same") stats.same++; else if (c.action === "create") stats.created++; else stats.updated++;
    }
    // 3. Chuyển công trình đã có sang cụm mới (giữ nguyên người làm việc) — trước khi đồng bộ từng cụm
    const moved = new Set<string>(); const touched = new Set<string>();
    for (const c of p._clusters) {
      const site = sites.get(c.code)!;
      const rows = await tx.siteProject.findMany({ where: { code: { in: c.projects.map((x) => x.code) }, siteId: { not: site.id } }, select: { id: true, siteId: true, users: { select: { id: true } } } });
      for (const r of rows) { touched.add(r.siteId); r.users.forEach((u) => moved.add(u.id)); await tx.siteProject.update({ where: { id: r.id }, data: { siteId: site.id } }); }
    }
    // 4. Danh sách công trình từng cụm theo file (thêm mới, đổi tên / thứ tự, bỏ công trình không còn)
    for (const c of p._clusters) {
      const site = sites.get(c.code)!;
      await syncSiteProjects(tx, site, c.projects.map((x) => ({ code: x.code, name: x.name, parts: x.parts.length ? x.parts.join("; ") : null })), allCodes);
      touched.add(site.id);
    }
    // 5. Người làm việc: cụm chính theo công trình (cụm cũ không còn công trình của người đó / ngừng dùng → cụm của công trình đầu tiên)
    const retiredIds = new Set(p._retired.map((x) => x.id));
    const users = await tx.user.findMany({ where: { OR: [{ id: { in: [...moved] } }, { siteId: { in: [...retiredIds] } }] }, select: { id: true, siteId: true, projects: { orderBy: { order: "asc" }, select: { siteId: true, site: { select: { locationId: true } } } } } });
    const mainOf = new Map(p._retired.map((x) => [x.id, x.main ? sites.get(x.main) ?? null : null]));
    for (const u of users) {
      const own = u.projects.map((x) => x.siteId);
      if (u.siteId && own.includes(u.siteId) && !retiredIds.has(u.siteId)) continue;
      const first = u.projects.find((x) => !retiredIds.has(x.siteId));
      const to = first ? { siteId: first.siteId, locationId: first.site.locationId } : u.siteId && mainOf.get(u.siteId) ? { siteId: mainOf.get(u.siteId)!.id, locationId: mainOf.get(u.siteId)!.locationId } : null;
      if (to) await tx.user.update({ where: { id: u.id }, data: to });
    }
    for (const [, site] of sites) await tx.user.updateMany({ where: { siteId: site.id, locationId: { not: site.locationId } }, data: { locationId: site.locationId } });
    // 6. Ngừng dùng cụm không có trong file: xoá phiếu KPI cụm còn trống, bỏ đại diện, ngừng dùng
    for (const x of p._retired) {
      if (x.dropSheets.length) await tx.siteKpiSheet.deleteMany({ where: { id: { in: x.dropSheets } } });
      await tx.unitRep.deleteMany({ where: { unit: "SITE", unitId: x.id } });
      await tx.site.update({ where: { id: x.id }, data: { active: false } });
    }
    // 7. Phiếu KPI chức danh của người đổi cụm: chia phần / gắn cụm lại · nhãn cụm trên phiếu
    await syncBchParts(tx, users.map((u) => u.id));
    await syncSiteSnapshots(tx, { siteIds: [...touched, ...[...sites.values()].map((x) => x.id)].filter((v, i, a) => a.indexOf(v) === i) });
  }, { timeout: 120_000 });
  await audit({ actorId: admin.id, action: "org.sites_imported", entityType: "Site", entityId: null, after: { file: fileName, ...stats, clusters: p.totals.clusters, retiredCodes: p._retired.map((x) => x.code), droppedSheets: p._retired.flatMap((x) => x.dropSheets).length, dropData: p.dropData, renamed: Object.fromEntries(p._rename) } });
  return stats;
}
