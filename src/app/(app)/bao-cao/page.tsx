import { ReportView, type SP } from "./report-view";

export const dynamic = "force-dynamic";

/** Báo cáo (mục theo ?muc= hoặc mục đầu tiên có phiếu) */
export default async function Page({ searchParams }: { searchParams: Promise<SP> }) {
  return <ReportView sp={await searchParams} />;
}
