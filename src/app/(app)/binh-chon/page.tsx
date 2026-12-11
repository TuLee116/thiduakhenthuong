import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { fmtDateTime } from "@/lib/labels";
import { myVotes } from "@/server/services/votes";

export default async function Page() {
  const a = await guard(requireActor());
  const votes = await myVotes(a);
  return (
    <div className="space-y-4">
      <div>
        <h1>Bình chọn phòng/ban/khối</h1>
        <p className="text-sm text-slate-600">Các cuộc bình chọn đang mở mà bạn thuộc đối tượng tham gia.</p>
      </div>
      {votes.length === 0 ? (
        <div className="card text-sm text-slate-600">Hiện không có cuộc bình chọn nào đang mở cho bạn.</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {votes.map((v) => (
            <Link key={v.id} href={`/binh-chon/${v.id}`} className="card block no-underline hover:border-brand-600">
              <div className="flex items-start justify-between gap-2">
                <div className="font-medium text-slate-900">{v.name}</div>
                {v.submittedAt ? <span className="badge bg-emerald-100 text-emerald-800">Đã gửi</span> : <span className="badge bg-amber-100 text-amber-800">Chưa bình chọn</span>}
              </div>
              <div className="mt-1 text-sm text-slate-600">{v.period}{v.submittedAt ? ` · Gửi lúc ${fmtDateTime(v.submittedAt)}` : ""}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
