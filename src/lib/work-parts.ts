/**
 * KIÊM NHIỆM: CBNV làm nhiều công trình (có thể thuộc nhiều cụm).
 *  - Trọng số % theo thời gian làm việc của từng công trình (User.projectWeights); công trình không ghi % → chia đều phần còn lại.
 *  - Gộp theo CỤM: mỗi cụm = 1 phần phiếu KPI chức danh, do đại diện cụm đó chấm; trọng số phần = tổng % các công trình trong cụm.
 *  - Điểm chung = Σ (trọng số phần × điểm A phần) / 100  ≤ điểm tối đa.
 */
export type WorkProject = { id: string; code: string; name: string; siteId: string };
export type WorkPart = { siteId: string; weight: number; projects: WorkProject[] };

const r2 = (x: number) => Math.round(x * 100) / 100;

/** % của từng công trình (tổng = 100). Lỗi khi % ghi vượt 100 hoặc đủ % mà tổng ≠ 100. */
export function projectShares(projects: WorkProject[], weights: Record<string, unknown> | null | undefined): { shares: Map<string, number>; error: string | null } {
  const shares = new Map<string, number>();
  if (!projects.length) return { shares, error: null };
  const given = new Map<string, number>();
  for (const p of projects) {
    const v = weights?.[p.id];
    if (typeof v === "number" && Number.isFinite(v)) given.set(p.id, v);
  }
  for (const v of given.values()) if (v <= 0 || v > 100) return { shares, error: "Trọng số mỗi công trình phải lớn hơn 0 và tối đa 100%" };
  const sum = [...given.values()].reduce((a, b) => a + b, 0);
  const rest = projects.filter((p) => !given.has(p.id));
  if (sum > 100.001) return { shares, error: `Tổng trọng số kiêm nhiệm ${r2(sum)}% vượt 100%` };
  if (!rest.length && Math.abs(sum - 100) > 0.01) return { shares, error: `Tổng trọng số kiêm nhiệm phải bằng 100% (đang ${r2(sum)}%)` };
  if (rest.length && sum >= 99.999) return { shares, error: "Đã ghi đủ 100% nhưng còn công trình chưa có trọng số" };
  const each = rest.length ? (100 - sum) / rest.length : 0;
  for (const p of projects) shares.set(p.id, given.get(p.id) ?? each);
  return { shares, error: null };
}

/** Các phần đánh giá theo cụm. Không có công trình → 1 phần ở cụm chính (nếu có). */
export function workParts(u: { siteId: string | null; projects: WorkProject[]; projectWeights?: unknown }): WorkPart[] {
  if (!u.projects.length) return u.siteId ? [{ siteId: u.siteId, weight: 100, projects: [] }] : [];
  const { shares } = projectShares(u.projects, (u.projectWeights ?? {}) as Record<string, unknown>);
  const fallback = shares.size ? shares : new Map(u.projects.map((p) => [p.id, 100 / u.projects.length]));
  const bySite = new Map<string, WorkPart>();
  // Giữ thứ tự: cụm chính trước, rồi theo thứ tự công trình
  for (const p of [...u.projects].sort((a, b) => Number(b.siteId === u.siteId) - Number(a.siteId === u.siteId))) {
    const part = bySite.get(p.siteId) ?? { siteId: p.siteId, weight: 0, projects: [] };
    part.weight += fallback.get(p.id) ?? 0;
    part.projects.push(p);
    bySite.set(p.siteId, part);
  }
  const parts = [...bySite.values()].map((x) => ({ ...x, weight: r2(x.weight) }));
  // Làm tròn để tổng đúng 100
  const diff = r2(100 - parts.reduce((a, x) => a + x.weight, 0));
  if (parts.length && diff) parts[0].weight = r2(parts[0].weight + diff);
  return parts;
}

/** Điểm chung có trọng số; null khi còn phần chưa có điểm */
export function weightedScore(parts: { weight: number; a: number | null }[]): number | null {
  if (!parts.length || parts.some((p) => p.a === null)) return null;
  return r2(parts.reduce((s, p) => s + (p.weight * (p.a as number)) / 100, 0));
}

/** "CT01:60; CT05:40" ↔ danh sách. Mã CT có thể kèm % sau dấu ":" hoặc trong ngoặc "(40%)". */
export function parseConcurrent(text: string): { code: string; weight: number | null }[] {
  return text.split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => {
    const m = /^(.+?)\s*(?::|\(|\s)\s*(\d+(?:[.,]\d+)?)\s*%?\s*\)?$/.exec(x);
    return m ? { code: m[1].trim(), weight: Number(m[2].replace(",", ".")) } : { code: x.replace(/%$/, "").trim(), weight: null };
  });
}
export const formatConcurrent = (items: { code: string; weight: number | null }[]) => items.map((x) => (x.weight === null ? x.code : `${x.code}:${x.weight}`)).join("; ");
