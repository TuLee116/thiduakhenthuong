"use client";
import { useState } from "react";
import { DateInput } from "@/components/date-input";
import { useRouter } from "next/navigation";
import { api, ErrorBox } from "@/components/client";

export default function NewPeriod() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ code: "", name: "", startDate: "", endDate: "", submitDeadline: "" });
  const [err, setErr] = useState<Error | null>(null);
  if (!open) return <button className="btn btn-primary" onClick={() => setOpen(true)}>+ Tạo đợt xét</button>;
  return (
    <form className="card grid gap-2 sm:grid-cols-6" onSubmit={async (e) => {
      e.preventDefault();
      try {
        const r = await api<{ id: string }>("/api/admin/periods", { body: { ...f, submitDeadline: `${f.submitDeadline}T23:59:59+07:00`, gradingRules: [{ label: "Xuất sắc", minPercent: 90 }, { label: "Tốt", minPercent: 80 }, { label: "Khá", minPercent: 65 }, { label: "Trung bình", minPercent: 50 }, { label: "Chưa đạt", minPercent: 0 }] } });
        router.push(`/quan-tri/dot-xet/${r.id}`);
      } catch (e) { setErr(e as Error); }
    }}>
      <div><label className="label">Mã đợt</label><input className="input" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} required /></div>
      <div className="sm:col-span-2"><label className="label">Tên đợt</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
      <div><label className="label">① Bắt đầu</label><DateInput value={f.startDate} onChange={(v) => setF({ ...f, startDate: v })} required /></div>
      <div><label className="label">② Hạn nộp hồ sơ</label><DateInput value={f.submitDeadline} onChange={(v) => setF({ ...f, submitDeadline: v })} required /></div>
      <div><label className="label">③ Kết thúc</label><DateInput value={f.endDate} onChange={(v) => setF({ ...f, endDate: v })} required /></div>
      <div className="flex gap-2 sm:col-span-6"><button className="btn btn-primary">Tạo và cấu hình</button><button type="button" className="btn" onClick={() => setOpen(false)}>Hủy</button></div>
      <div className="sm:col-span-6"><ErrorBox error={err} /></div>
    </form>
  );
}
