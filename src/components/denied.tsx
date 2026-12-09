import Link from "next/link";

/** Màn hình "chưa được cấp quyền" dùng chung (thay cho lỗi hệ thống khi mở trang không thuộc vai trò) */
export function Denied({ title = "Chưa được cấp quyền", children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="place-denied mx-auto max-w-xl py-6 sm:py-12">
      <div className="card space-y-4 border-amber-200 p-6 text-center sm:p-8" role="alert">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl text-amber-700" aria-hidden>!</div>
        <h1>{title}</h1>
        <p className="text-slate-600">{children}</p>
        <div className="flex justify-center gap-2"><Link href="/tong-quan" className="btn btn-primary">← Về Tổng quan</Link></div>
      </div>
    </div>
  );
}
