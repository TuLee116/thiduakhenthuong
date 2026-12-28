/** Chuyển BTH của Cấp 1 (nominationBoard) thành dữ liệu cho bảng — theo loại đơn vị */
import type { nominationBoard } from "@/server/services/nominations";
import type { BoardUnit } from "./nomination-board";

export function boardUnits(b: Awaited<ReturnType<typeof nominationBoard>>, type: "SITE" | "BLOCK"): BoardUnit[] {
  return b.flatMap((pp) => pp.units.filter((u) => u.type === type).map((u) => ({
    type: u.type, id: u.id, name: u.name, limit: u.limit, periodId: pp.period.id, periodName: pp.period.name, open: pp.open || (pp.closed && u.list?.status === "RETURNED"), others: pp.others, pdf: type === "SITE" ? pp.pdf : null,
    list: u.list ? { id: u.list.id, status: u.list.status, returnReason: u.list.returnReason } : null,
    members: u.members.map((m) => ({ ...m, item: m.item ? { ...m.item, sheetStatus: m.item.sheetStatus ?? null } : null })),
  })));
}
