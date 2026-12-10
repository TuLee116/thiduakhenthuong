import Link from "next/link";
import { redirect } from "next/navigation";
import { canSeeOverview, homeFor } from "@/server/services/access";
import type { Actor } from "@/lib/auth";
import { placeAccess, type Place } from "@/server/services/evaluations";
import { getUiSettings } from "@/server/services/ui-settings";
import PlaceView from "./place-view";

/** Vào đúng khối → màn hình đánh giá; sai khối → màn hình lưu ý, nút về Tổng quan */
export default async function PlaceGuard({ actor, place, all }: { actor: Actor; place: Place; all: boolean }) {
  // Quy trình mới: màn đánh giá theo khối (luồng cũ) chỉ cho BKS / HĐQT; người khác về đúng phần việc
  if (!(await canSeeOverview(actor))) redirect(await homeFor(actor));
  const [acc, ui] = await Promise.all([placeAccess(actor, place), getUiSettings()]);
  if (acc.allowed) return <PlaceView actor={actor} place={place} all={all} />;
  const name = (p: Place) => (p === "OFFICE" ? ui.welcome.office : ui.welcome.site);
  const own = acc.ownPlace;
  return (
    <div className="place-denied mx-auto max-w-xl py-6 sm:py-12">
      <div className="card space-y-4 border-amber-200 p-6 text-center sm:p-8" role="alert">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl text-amber-700" aria-hidden>!</div>
        <h1>Không thuộc khối {name(place)}</h1>
        <p className="text-slate-600">
          Màn hình <b>Đánh giá {name(place)}</b> chỉ dành cho CBNV làm việc tại {place === "OFFICE" ? "Văn phòng" : "các Khu vực / Cụm công trình"} và người được phân công duyệt, chốt hồ sơ của khối này.
          {own && <> Tài khoản của bạn thuộc khối <b>{name(own)}</b>.</>}
        </p>
        <p className="text-sm text-slate-500">Nếu thông tin nơi làm việc chưa đúng, vui lòng liên hệ quản trị để cập nhật.</p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link href="/tong-quan" className="btn btn-primary">← Về Tổng quan</Link>
        </div>
      </div>
    </div>
  );
}
