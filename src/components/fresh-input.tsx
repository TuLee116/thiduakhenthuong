"use client";
import { useState, type InputHTMLAttributes } from "react";

/**
 * Ô nhập số trên phiếu: bấm vào → ô trống sẵn để gõ (số đang có hiện mờ làm gợi ý), không phải xoá rồi mới gõ.
 * Rời ô mà chưa gõ gì → giữ nguyên số cũ. Gõ rồi xoá hết → để trống (như xoá ô).
 */
export function FreshInput({ value, placeholder, onFocus, onBlur, onChange, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  const [edit, setEdit] = useState<string | null>(null);
  const cur = value === undefined || value === null ? "" : String(value);
  return (
    <input {...rest}
      value={edit ?? cur}
      placeholder={edit === "" && cur ? cur : placeholder}
      onFocus={(e) => { setEdit(""); onFocus?.(e); }}
      onChange={(e) => { setEdit(e.target.value); onChange?.(e); }}
      onBlur={(e) => { setEdit(null); onBlur?.(e); }} />
  );
}
