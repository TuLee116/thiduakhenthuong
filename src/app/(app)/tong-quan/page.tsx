import { OverviewView } from "./overview-view";

export const dynamic = "force-dynamic";

/** Tổng quan – toàn đợt */
export default async function Page({ searchParams }: { searchParams: Promise<{ periodId?: string }> }) {
  return <OverviewView sp={await searchParams} />;
}
