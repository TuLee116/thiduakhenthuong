"use client";
import { useEffect, useState } from "react";

/** Ảnh công trình bên phải Welcome: tự đổi ảnh sáng/tối theo theme; ảnh lỗi → ẩn, giữ nền chuyển màu */
export function WelcomePhoto({ light, dark, position }: { light: string | null; dark: string | null; position: string }) {
  const [isDark, setDark] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    const el = document.documentElement;
    const sync = () => setDark(el.dataset.theme === "dark");
    sync();
    const obs = new MutationObserver(sync);
    obs.observe(el, { attributes: true, attributeFilter: ["data-theme"] });
    return () => obs.disconnect();
  }, []);
  const src = (isDark && dark) || light;
  if (!src || failed === src) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" aria-hidden="true" referrerPolicy="no-referrer" style={{ ["--photo-position" as string]: position }} onError={() => setFailed(src)} />;
}
