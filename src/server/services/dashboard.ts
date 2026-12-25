import { BLOCK_KPI_ENABLED } from "@/config/features";
/**
 * Việc của tôi (chuông thông báo, số đếm menu, Tổng quan) — quy trình đại diện đơn vị 3 cấp:
 *  phiếu KPI cụm, KPI cá nhân theo chức danh, phiếu tự luận văn phòng đến lượt mình; bình chọn chưa gửi.
 */
import { cache } from "react";
import type { Actor } from "@/lib/auth";
import { myKpiSheetTasks } from "./site-kpi-sheets";
import { myBchTasks } from "./bch-kpi-sheets";
import { myEssayTasks } from "./essay";
import { myVoteList, myVotes } from "./votes";
import { myBlockTasks } from "./block-kpi-sheets";
import { myNominationTasks } from "./nominations";

const LEVEL = (s: string) => (s === "IN_REVIEW" ? "Cấp 2 – duyệt" : s === "PENDING_FINAL" ? "Cấp 3 – xác nhận" : s === "RETURNED" ? "Bị trả lại – sửa" : "Cấp 1 – chấm");

export const myTasks = cache(async (actor: Actor) => {
  const [kpi, bch, essay, votes, block, nom] = await Promise.all([myKpiSheetTasks(actor), myBchTasks(actor), myEssayTasks(actor), myVotes(actor), BLOCK_KPI_ENABLED ? myBlockTasks(actor) : Promise.resolve([]), myNominationTasks(actor)]);
  const allVotes = await myVoteList(actor); // kể cả cuộc chưa mở / đã đóng: người chỉ bình chọn vẫn vào được trang Bình chọn
  const tone = (s: string) => (s === "RETURNED" ? "warn" as const : "info" as const);
  const openVotes = votes.filter((v) => !v.submittedAt);
  const items = [
    ...kpi.map((k) => ({ key: `kpi-${k.id}`, href: `/kpi-cum/${k.id}`, title: `KPI cụm · ${LEVEL(k.status)}`, sub: k.name, tone: tone(k.status) })),
    ...bch.map((k) => ({ key: `bch-${k.id}`, href: `/kpi-bch/${k.id}`, title: `KPI cá nhân theo chức danh · ${LEVEL(k.status)}`, sub: `${k.name} · ${k.title}`, tone: tone(k.status) })),
    ...block.map((k) => ({ key: `khoi-${k.id}`, href: `/kpi-khoi/${k.id}`, title: `KPI Khối / Phòng / Ban · ${LEVEL(k.status)}`, sub: k.name, tone: tone(k.status) })),
    ...essay.map((k) => ({ key: `essay-${k.id}`, href: `/phieu-tu-luan/${k.id}`, title: `Phiếu tự luận ${k.unit ? "tập thể" : "cá nhân"} · ${LEVEL(k.status)}`, sub: k.name, tone: tone(k.status) })),
    ...nom.map((n) => ({ key: `nom-${n.id}`, href: n.unitType === "SITE" ? "/kpi-bch" : "/phieu-tu-luan", title: n.returned ? "BTH đề xuất khen thưởng · Bị trả lại – sửa" : n.status === "PENDING_FINAL" ? "BTH đề xuất khen thưởng · Cấp 3 – chờ Lãnh đạo chốt" : "BTH đề xuất khen thưởng · Cấp 2 – chờ BKS duyệt", sub: n.name, tone: n.returned ? "warn" as const : "info" as const })),
    ...openVotes.map((v) => ({ key: `vote-${v.id}`, href: `/binh-chon/${v.id}`, title: "Bình chọn phòng/ban/khối chưa gửi", sub: v.name, tone: "info" as const })),
  ];
  const nomSite = nom.filter((n) => n.unitType === "SITE").length;
  return { kpi: kpi.length, bch: bch.length + nomSite, essay: essay.length + nom.length - nomSite, block: block.length, votes: openVotes.length, votesTotal: allVotes.length, items };
});
export type MyTasks = Awaited<ReturnType<typeof myTasks>>;
