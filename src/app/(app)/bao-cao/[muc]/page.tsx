import { notFound } from "next/navigation";
import { ReportView, type SP } from "../report-view";
import { MUC } from "../muc";

export const dynamic = "force-dynamic";

/** Báo cáo từng mục (menu trái): /bao-cao/ca-nhan-cong-trinh · ca-nhan-van-phong · cum-cong-trinh · phong-ban */
export default async function Page({ params, searchParams }: { params: Promise<{ muc: string }>; searchParams: Promise<SP> }) {
  const { muc } = await params;
  if (!MUC.some((m) => m.slug === muc)) notFound();
  return <ReportView sp={await searchParams} slug={muc} />;
}
