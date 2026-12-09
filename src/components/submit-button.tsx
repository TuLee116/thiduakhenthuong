"use client";
import { useFormStatus } from "react-dom";

/** Nút gửi của bộ lọc (next/form): khi đang tải → hiện "Đang tải…", khóa nút (không bấm dồn) và thanh tiến trình trên cùng */
export function SubmitButton({ className = "btn", children }: { className?: string; children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <>
      <button className={className} disabled={pending} aria-busy={pending}>{pending ? "Đang tải…" : children}</button>
      {pending && <span className="nav-progress" aria-hidden />}
    </>
  );
}
