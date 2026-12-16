import { notFound } from "next/navigation";
import { OverviewView } from "../overview-view";
import { MUC } from "../../bao-cao/muc";

export const dynamic = "force-dynamic";

/** Tổng quan từng mục (menu trái): /tong-quan/ca-nhan-cong-trinh · ca-nhan-van-phong · cum-cong-trinh · phong-ban */
export default async function Page({ params, searchParams }: { params: Promise<{ muc: string }>; searchParams: Promise<{ periodId?: string }> }) {
  const { muc } = await params;
  if (!MUC.some((m) => m.slug === muc)) notFound();
  return <OverviewView sp={await searchParams} slug={muc} />;
}
