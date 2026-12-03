import fs from "fs";
import path from "path";

/** Ảnh nhận diện đặt trong public/theme/ (nen, van-phong, cong-trinh, logo, logo-trang). Không có → null. */
export function themeImage(name: string) {
  for (const ext of ["svg", "png", "webp", "jpg", "jpeg"]) {
    if (fs.existsSync(path.join(process.cwd(), "public", "theme", `${name}.${ext}`))) return `/theme/${name}.${ext}`;
  }
  return null;
}
