import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { fmtDateTime } from "@/lib/labels";
import { myVoteList } from "@/server/services/votes";

export default async function Page() {
  const a = await guard(requireActor());
  const votes = await myVoteList(a);
  return (
    <div className="space-y-4">
      <div>
        <h1>Bình chọn phòng ban</h1>
        <p className="text-sm text-slate-600">Các cuộc bình chọn có tên bạn trong danh sách người bình chọn.</p>
      </div>
      {votes.length === 0 ? (
        <div className="card text-sm text-slate-600">Bạn chưa có tên trong danh sách người bình chọn của cuộc bình chọn nào.</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {votes.map((v) => {
            const badge = v.status === "DRAFT" ? <span className="badge bg-slate-100 text-slate-700">Chưa mở</span>
              : v.submittedAt ? <span className="badge bg-emerald-100 text-emerald-800">Đã gửi</span>
              : v.status === "CLOSED" ? <span className="badge bg-slate-100 text-slate-700">Đã đóng</span>
              : <span className="badge bg-amber-100 text-amber-800">Chưa bình chọn</span>;
            const body = (
              <>
                <div className="flex items-start justify-between gap-2"><div className="font-medium">{v.name}</div>{badge}</div>
                <div className="mt-1 text-sm text-slate-600">{v.period}{v.submittedAt ? ` · Gửi lúc ${fmtDateTime(v.submittedAt)}` : v.status === "DRAFT" ? " · Ban Kiểm soát chưa mở bình chọn — bạn đã có tên trong danh sách, chờ mở phiếu" : v.status === "CLOSED" ? " · Đã kết thúc" : ""}</div>
              </>
            );
            return v.status === "DRAFT"
              ? <div key={v.id} className="card block opacity-80">{body}</div>
              : <Link key={v.id} href={`/binh-chon/${v.id}`} className="card block no-underline hover:border-brand-600">{body}</Link>;
          })}
        </div>
      )}
    </div>
  );
}
