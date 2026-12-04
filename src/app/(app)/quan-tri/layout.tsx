import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { guard } from "@/lib/page";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await guard(requireAdmin());
  const nav = [
    ["/quan-tri", "Tổng quan"],
    ["/quan-tri/tai-khoan", "Tài khoản"],
    ["/quan-tri/nhap-excel", "Nhập Excel"],
    ["/quan-tri/to-chuc", "Tổ chức"],
    ["/quan-tri/tieu-chi", "Hệ quy chiếu"],
    ["/quan-tri/dot-xet", "Đợt xét"],
    ["/quan-tri/binh-chon", "Bình chọn"],
    ["/quan-tri/bks", "Quyền màn hình tổng"],
    ["/quan-tri/giao-dien", "Giao diện"],
    ["/quan-tri/nhat-ky", "Nhật ký"],
  ];
  return (
    <div className="space-y-4">
      <nav className="flex gap-1 overflow-x-auto border-b border-slate-200 pb-1">
        {nav.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded px-2 py-1 text-sm no-underline hover:bg-slate-100">{l}</Link>)}
      </nav>
      {children}
    </div>
  );
}
