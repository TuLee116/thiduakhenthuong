import Link from "next/link";
import { Role } from "@prisma/client";
import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { myEvaluations, queue } from "@/server/services/evaluations";
import { myVotes } from "@/server/services/votes";
import { StatusBadge } from "@/components/ui";
import { fmtDate, fmtNum } from "@/lib/labels";

export default async function Home() {
  const a = await guard(requireActor());
  const [mine, rev, fin, dept, votes] = await Promise.all([
    myEvaluations(a),
    a.roles.has(Role.MANAGER) ? queue(a, "review") : Promise.resolve([]),
    a.roles.has(Role.FINALIZER) ? queue(a, "final") : Promise.resolve([]),
    a.roles.has(Role.FUNCTIONAL_BOARD) ? queue(a, "dept") : Promise.resolve([]),
    myVotes(a),
  ]);
  const deptOpen = dept.filter((d) => d.status === "DRAFT" || d.status === "RETURNED");
  const cards = [
    a.roles.has(Role.MANAGER) && { href: "/danh-gia-nhan-su", label: "Hồ sơ chờ bạn duyệt", n: rev.length },
    a.roles.has(Role.FINALIZER) && { href: "/cho-chot", label: "Hồ sơ chờ bạn chốt", n: fin.length },
    a.roles.has(Role.FUNCTIONAL_BOARD) && { href: "/danh-gia-phong-ban", label: "Phiếu phòng ban cần chấm", n: deptOpen.length },
    votes.length > 0 && { href: "/danhgia/vp#binh-chon", label: "Bình chọn phòng/ban/khối chưa gửi", n: votes.filter((v) => !v.submittedAt).length },
  ].filter(Boolean) as { href: string; label: string; n: number }[];
  return (
    <>
      <h1>Xin chào, {a.fullName}</h1>
      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <Link key={c.href} href={c.href} className="card no-underline hover:border-brand-600">
              <div className="text-3xl font-semibold text-brand-800">{c.n}</div>
              <div className="text-sm text-slate-600">{c.label}</div>
            </Link>
          ))}
        </div>
      )}
      <section className="space-y-2">
        <h2>Hồ sơ tự đánh giá của bạn</h2>
        {mine.length === 0 ? (
          <p className="muted">Bạn chưa thuộc đối tượng của đợt xét nào.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {mine.map((e) => (
              <Link key={e.id} href={`/ho-so/${e.id}`} className="card block no-underline hover:border-brand-600">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-slate-900">{e.period.name}</div>
                  <StatusBadge s={e.status} />
                </div>
                <div className="mt-1 text-sm text-slate-600">Hạn nộp: {fmtDate(e.period.submitDeadline)} · Điểm tự chấm: {fmtNum(e.selfScore?.toString())}</div>
                {e.status === "RETURNED" && <div className="mt-2 text-sm text-amber-700">Trả bổ sung: {e.returnReason}</div>}
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  );
}
