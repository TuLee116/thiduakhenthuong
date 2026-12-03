import Link from "next/link";
import { requireActor } from "@/lib/auth";
import { AppError } from "@/lib/errors";
import { guard } from "@/lib/page";
import { ballotForm } from "@/server/services/votes";
import BallotForm from "./form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const { id } = await params;
  try {
    const data = await guard(ballotForm(a, id));
    return <BallotForm data={JSON.parse(JSON.stringify(data))} />;
  } catch (e) {
    if (e instanceof AppError && e.code === "FORBIDDEN")
      return (
        <div className="card space-y-2">
          <h1>Không có quyền bình chọn</h1>
          <p className="muted">{e.message}</p>
          <Link href="/danhgia/vp" className="btn btn-sm">Quay lại</Link>
        </div>
      );
    throw e;
  }
}
