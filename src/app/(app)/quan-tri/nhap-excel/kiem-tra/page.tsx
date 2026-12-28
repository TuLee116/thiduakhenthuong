import { guard } from "@/lib/page";
import { requireAdmin } from "@/lib/auth";
import { dataCheck } from "@/server/services/data-check";
import { Panel, Stats, Status } from "@/components/import-kit";
import { ImportTabs } from "../tabs";

export const dynamic = "force-dynamic";
const LV = { bad: ["Cần sửa", "bg-red-100 text-red-700"], warn: ["Rà soát", "bg-amber-100 text-amber-800"], info: ["Tham khảo", "bg-slate-100 text-slate-600"] } as const;

/** Rà soát dữ liệu đang có trên hệ thống — chỉ đọc, xuất Excel để sửa rồi nhập lại */
export default async function Page() {
  const { groups, total } = await dataCheck(await guard(requireAdmin()));
  const n = (l: "bad" | "warn") => groups.filter((g) => g.level === l).reduce((t, g) => t + g.rows.length, 0);
  return (
    <div className="space-y-4">
      <ImportTabs active="kiem-tra" />
      <Panel title="Kiểm tra dữ liệu" lead="Rà toàn bộ CBNV, phân công và danh sách đề xuất đang có trên hệ thống. Trang này chỉ đọc, không sửa dữ liệu.">
        <div className="flex flex-wrap items-center gap-3">
          <a className="btn btn-primary no-underline" href="/api/admin/import/kiem-tra">⬇ Xuất Excel để sửa</a>
          <span className="text-sm text-[var(--shell-muted)]">Sửa ở trang tính đầu tiên rồi tải lên lại ở bước 1.</span>
        </div>
      </Panel>
      <Stats items={[{ l: "CBNV đang hoạt động", v: total }, { l: "Cần sửa", v: n("bad"), tone: n("bad") ? "bad" : "ok" }, { l: "Rà soát", v: n("warn"), tone: n("warn") ? "warn" : "ok" }]} />
      {n("bad") === 0 && <Status tone="ok">✓ Không có trường hợp nào cần sửa ngay</Status>}
      {groups.map((g) => (
        <details key={g.key} className="card" open={g.level === "bad" && g.rows.length > 0}>
          <summary className="cursor-pointer"><span className={`badge mr-2 ${g.rows.length ? LV[g.level][1] : "bg-emerald-100 text-emerald-800"}`}>{g.rows.length ? LV[g.level][0] : "Đạt"}</span><b>{g.title}</b> · {g.rows.length}</summary>
          <p className="mt-2 text-sm"><b>Ảnh hưởng:</b> {g.effect} <b>Cách xử lý:</b> {g.fix}</p>
          {g.rows.length > 0 && (
            <div className="tbl-wrap mt-2 max-h-[60vh] overflow-auto"><table className="tbl text-sm">
              <thead><tr><th>Họ và tên</th><th>Chức vụ</th><th>Nơi làm việc</th><th>Người chấm</th><th>Chi tiết</th></tr></thead>
              <tbody>{g.rows.map((r, i) => <tr key={i}><td className="font-semibold">{r.name}</td><td>{r.position}</td><td>{r.place}</td><td>{r.evaluators || "—"}</td><td>{r.detail}</td></tr>)}</tbody>
            </table></div>
          )}
        </details>
      ))}
    </div>
  );
}
