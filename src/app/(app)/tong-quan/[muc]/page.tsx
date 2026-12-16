import { redirect } from "next/navigation";

/** Đường dẫn cũ /tong-quan/<mục> → Kết quả đánh giá của mục đó */
export default async function Page({ params, searchParams }: { params: Promise<{ muc: string }>; searchParams: Promise<{ periodId?: string }> }) {
  const [{ muc }, { periodId }] = await Promise.all([params, searchParams]);
  redirect(`/bao-cao/${encodeURIComponent(muc)}${periodId ? `?periodId=${encodeURIComponent(periodId)}` : ""}`);
}
