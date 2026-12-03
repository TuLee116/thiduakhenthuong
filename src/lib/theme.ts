import fs from "fs";
import path from "path";

/** Ảnh nhận diện đặt trong public/theme/ (nen, van-phong, cong-trinh, logo, logo-trang). Không có → null. */
export function themeImage(name: string) {
  for (const ext of ["svg", "png", "webp", "jpg", "jpeg"]) {
    if (fs.existsSync(path.join(process.cwd(), "public", "theme", `${name}.${ext}`))) return `/theme/${name}.${ext}`;
  }
  return null;
}

/** Asset kèm kích thước nội tại (PNG: IHDR; SVG: viewBox / width-height) để giữ đúng tỷ lệ, không kéo giãn */
export function themeAsset(name: string): { src: string; width: number; height: number } | null {
  const src = themeImage(name);
  if (!src) return null;
  const file = path.join(process.cwd(), "public", src);
  try {
    if (src.endsWith(".png")) {
      const b = fs.readFileSync(file).subarray(16, 24);
      return { src, width: b.readUInt32BE(0), height: b.readUInt32BE(4) };
    }
    if (src.endsWith(".svg")) {
      const t = fs.readFileSync(file, "utf8");
      const vb = t.match(/viewBox="[\d.\s-]*?([\d.]+)\s+([\d.]+)"/);
      if (vb) return { src, width: Number(vb[1]), height: Number(vb[2]) };
      const w = t.match(/width="([\d.]+)/), h = t.match(/height="([\d.]+)/);
      if (w && h) return { src, width: Number(w[1]), height: Number(h[1]) };
    }
  } catch {
    /* đọc lỗi → bỏ qua kích thước */
  }
  return null;
}
