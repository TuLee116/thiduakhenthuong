import { redirect } from "next/navigation";

/** Đường dẫn cũ → Đánh giá Công trình */
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const q = new URLSearchParams(await searchParams).toString();
  redirect(`/danhgia/ct${q ? `?${q}` : ""}`);
}
