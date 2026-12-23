/**
 * Đầu trang quản trị gọn: tiêu đề + 1 dòng mô tả + "Hướng dẫn chi tiết" thu gọn (gạch đầu dòng).
 * Dùng được trong cả server và client component (không cần JS — thẻ details).
 */
import type { ReactNode } from "react";

export function PageIntro({ title, lead, help, aside }: { title?: ReactNode; lead?: ReactNode; help?: ReactNode[]; aside?: ReactNode }) {
  return (
    <div className="pi">
      <div className="pi-row">
        <div className="min-w-0">
          {title && <h1 className="!mb-0">{title}</h1>}
          {lead && <p className="pi-lead">{lead}</p>}
        </div>
        {aside && <div className="ml-auto">{aside}</div>}
      </div>
      {help && help.length > 0 && <Help items={help} />}
    </div>
  );
}

/** Mục "Hướng dẫn chi tiết" thu gọn */
export function Help({ items, label = "Hướng dẫn chi tiết" }: { items: ReactNode[]; label?: string }) {
  return (
    <details className="ik-help pi-help">
      <summary>{label}</summary>
      <div className="ik-help-body"><ul>{items.map((x, i) => <li key={i}>{x}</li>)}</ul></div>
    </details>
  );
}

/** Ghi chú cách tính / xếp hạng ở trang tổng hợp — thu gọn, bấm mới xem */
export function SumNote({ children, label = "Cách tính điểm, xếp hạng" }: { children: ReactNode; label?: string }) {
  return (
    <details className="sum-note sum-note--coll">
      <summary>{label}</summary>
      <div className="mt-1">{children}</div>
    </details>
  );
}
