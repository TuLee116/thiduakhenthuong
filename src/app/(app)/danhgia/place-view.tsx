import Link from "next/link";
import { Role } from "@prisma/client";
import type { Actor } from "@/lib/auth";
import { myEvaluations, queue, type Place } from "@/server/services/evaluations";
import { myVotes } from "@/server/services/votes";
import { Empty, QueueTable, StatusBadge, Tabs } from "@/components/ui";
import { fmtDate, fmtDateTime, fmtNum } from "@/lib/labels";

const TITLE: Record<Place, { h1: string; desc: string; base: string }> = {
  CLUSTER: {
    h1: "Đánh giá BCH – ngoài công trình",
    desc: "Hồ sơ của CBNV làm việc tại các Khu vực / Cụm công trình: tự đánh giá, Ban chỉ huy duyệt, người có thẩm quyền chốt.",
    base: "/danhgia/bch",
  },
  OFFICE: {
    h1: "Đánh giá VP – trong văn phòng",
    desc: "Hồ sơ của CBNV làm việc tại Văn phòng, phiếu đánh giá phòng ban và bình chọn phòng/ban/khối của cấp BĐH – BTGĐ.",
    base: "/danhgia/vp",
  },
};

export default async function PlaceView({ actor, place, all }: { actor: Actor; place: Place; all: boolean }) {
  const t = TITLE[place];
  const has = (r: Role) => actor.roles.has(r);
  const [mine, rev, fin, dept, votes] = await Promise.all([
    myEvaluations(actor, place),
    queue(actor, "review", { all, place }),
    queue(actor, "final", { all, place }),
    place === "OFFICE" && has(Role.FUNCTIONAL_BOARD) ? queue(actor, "dept", { all: true, place }) : Promise.resolve([]),
    place === "OFFICE" ? myVotes(actor) : Promise.resolve([]),
  ]);
  const showReview = has(Role.MANAGER) || rev.length > 0;
  const showFinal = has(Role.FINALIZER) || fin.length > 0;
  const deptOpen = dept.filter((d) => d.status === "DRAFT" || d.status === "RETURNED");
  const votesOpen = votes.filter((v) => !v.submittedAt);

  const cards = [
    showReview && { href: "#duyet", label: all ? "Hồ sơ trong tuyến duyệt" : "Hồ sơ chờ bạn duyệt", n: rev.length },
    showFinal && { href: "#chot", label: all ? "Hồ sơ trong tuyến chốt" : "Hồ sơ chờ bạn chốt", n: fin.length },
    dept.length > 0 && { href: "#phong-ban", label: "Phiếu phòng ban cần chấm", n: deptOpen.length },
    votes.length > 0 && { href: "#binh-chon", label: "Bình chọn chưa gửi", n: votesOpen.length },
  ].filter(Boolean) as { href: string; label: string; n: number }[];

  return (
    <>
      <div>
        <h1>{t.h1}</h1>
        <p className="muted">{t.desc}</p>
      </div>
      {cards.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map((c) => (
            <a key={c.href} href={c.href} className="card no-underline hover:border-brand-600">
              <div className="text-3xl font-semibold text-brand-800">{c.n}</div>
              <div className="text-sm text-slate-600">{c.label}</div>
            </a>
          ))}
        </div>
      )}

      {place === "OFFICE" && votes.length > 0 && (
        <section id="binh-chon" className="space-y-2">
          <h2>Bình chọn phòng/ban/khối</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {votes.map((v) => (
              <Link key={v.id} href={`/danhgia/vp/binh-chon/${v.id}`} className="card block no-underline hover:border-brand-600">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-medium text-slate-900">{v.name}</div>
                  {v.submittedAt ? <span className="badge bg-emerald-100 text-emerald-800">Đã gửi</span> : <span className="badge bg-amber-100 text-amber-800">Chưa bình chọn</span>}
                </div>
                <div className="mt-1 text-sm text-slate-600">{v.period}{v.submittedAt ? ` · Gửi lúc ${fmtDateTime(v.submittedAt)}` : ""}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2>Hồ sơ tự đánh giá của tôi</h2>
        {mine.length === 0 ? (
          <Empty>Bạn không có hồ sơ {place === "CLUSTER" ? "tại khu vực công trình" : "tại văn phòng"} trong đợt xét nào.</Empty>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Đợt xét</th><th>Hạn nộp</th><th>Trạng thái</th><th className="text-right">Tự chấm</th><th className="text-right">Kết quả</th><th></th></tr></thead>
              <tbody>
                {mine.map((e) => (
                  <tr key={e.id}>
                    <td>{e.period.name}</td>
                    <td>{fmtDate(e.period.submitDeadline)}</td>
                    <td><StatusBadge s={e.status} /></td>
                    <td className="text-right">{fmtNum(e.selfScore?.toString())}</td>
                    <td className="text-right">{e.published ? `${fmtNum(e.finalScore?.toString())} · ${e.classification ?? ""}` : "Chưa công bố"}</td>
                    <td><Link className="btn btn-sm" href={`/ho-so/${e.id}`}>Mở</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {(showReview || showFinal) && (
        <Tabs active={all ? "all" : "pending"} items={[{ key: "pending", label: "Đang chờ tôi", href: `${t.base}` }, { key: "all", label: "Tất cả trong tuyến của tôi", href: `${t.base}?tat_ca=1` }]} />
      )}
      {showReview && (
        <section id="duyet" className="space-y-2">
          <h2>{place === "CLUSTER" ? "Ban chỉ huy / CBQL duyệt" : "CBQL duyệt"}</h2>
          <QueueTable rows={rev} empty="Không có hồ sơ nào đang chờ bạn duyệt." />
        </section>
      )}
      {showFinal && (
        <section id="chot" className="space-y-2">
          <h2>Chốt hồ sơ</h2>
          <QueueTable rows={fin} empty="Không có hồ sơ/phiếu nào đang chờ bạn chốt." />
        </section>
      )}
      {dept.length > 0 && (
        <section id="phong-ban" className="space-y-2">
          <h2>Phiếu đánh giá phòng ban</h2>
          <QueueTable rows={dept} empty="Bạn chưa được phân công chấm phiếu phòng ban nào." />
        </section>
      )}
    </>
  );
}
