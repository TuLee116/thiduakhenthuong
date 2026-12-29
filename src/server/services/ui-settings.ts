import { cache } from "react";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { audit } from "@/lib/audit";
import { parseVideo, VIDEO_HINT } from "@/lib/video";
import { assertAdmin, type Actor } from "@/lib/auth";

const KEY = "ui";
const text = (max: number) => z.string().trim().min(1, "Không được để trống").max(max, `Tối đa ${max} ký tự`);

/** Nội dung văn bản + bố cục giao diện do quản trị chỉnh */
export const uiSettingsSchema = z.object({
  welcome: z.object({
    pageTitle: text(120),
    brand: text(150),
    heading: text(120),
    intro: z.string().trim().max(300),
    // Tên gọi 2 khối — dùng ở menu/thông báo "không thuộc khối"
    office: text(60),
    site: text(60),
    login: text(40),
  }),
  login: z.object({
    heading: text(120),
    subtitle: z.string().trim().max(200),
    idLabel: text(60),
    help: z.string().trim().max(300),
    /** Video dưới khung đăng nhập: link YouTube / tệp video https; "" = ẩn */
    video: z.string().trim().max(500).refine((v) => !v || !!parseVideo(v), `Link video không dùng được. ${VIDEO_HINT}`),
  }),
  home: z.object({
    eyebrow: z.string().trim().max(60),
    heading: text(120),
    subtitle: z.string().trim().max(200),
  }),
  credit: z.object({
    line1: z.string().trim().max(160),
    line2: z.string().trim().max(160),
  }),
  layout: z.object({
    align: z.enum(["center", "left"]),
    headingSize: z.enum(["sm", "md", "lg"]),
    headingUppercase: z.boolean(),
    glassPanel: z.boolean(),
    showLogoTmn: z.boolean(),
    showLogo15: z.boolean(),
  }),
});
export type UiSettings = z.infer<typeof uiSettingsSchema>;

/** Mặc định = nội dung đang dùng trước khi có trang cấu hình */
export const UI_DEFAULTS: UiSettings = {
  welcome: {
    pageTitle: "Thi đua – Khen thưởng | Tân Minh Nhân",
    brand: "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân",
    heading: "Thi đua & Khen thưởng.",
    intro: "Ghi nhận nỗ lực. Tôn vinh giá trị.\nCùng nhau kiến tạo thành công.",
    office: "Văn phòng",
    site: "Công trình",
    login: "Đăng nhập",
  },
  login: {
    heading: "Thi đua – Khen thưởng",
    subtitle: "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân",
    idLabel: "ID đăng nhập",
    help: "Quên mật khẩu? Liên hệ quản trị viên để được cấp lại.",
    video: "https://youtu.be/hMzCe-VkeyU",
  },
  home: {
    eyebrow: "Tân Minh Nhân",
    heading: "Đánh giá thi đua & Khen thưởng",
    subtitle: "Ghi nhận nỗ lực. Tôn vinh giá trị. Cùng nhau phát triển.",
  },
  credit: {
    line1: "Hệ thống xây dựng bởi Ban Kiểm soát",
    line2: "Công ty Cổ phần Xây dựng Kiến trúc Tân Minh Nhân",
  },
  layout: {
    align: "center",
    headingSize: "lg",
    headingUppercase: false,
    glassPanel: true,
    showLogoTmn: true,
    showLogo15: true,
  },
};

/** Gộp giá trị đã lưu lên mặc định (bổ sung trường mới về sau không làm hỏng bản đã lưu) */
function merge(saved: unknown): UiSettings {
  const s = (saved && typeof saved === "object" ? saved : {}) as Partial<Record<keyof UiSettings, object>>;
  const out = {
    welcome: { ...UI_DEFAULTS.welcome, ...(s.welcome ?? {}) },
    login: { ...UI_DEFAULTS.login, ...(s.login ?? {}) },
    home: { ...UI_DEFAULTS.home, ...(s.home ?? {}) },
    credit: { ...UI_DEFAULTS.credit, ...(s.credit ?? {}) },
    layout: { ...UI_DEFAULTS.layout, ...(s.layout ?? {}) },
  };
  const r = uiSettingsSchema.safeParse(out);
  return r.success ? r.data : UI_DEFAULTS; // dữ liệu hỏng → dùng mặc định, không làm sập trang
}

/** Đọc cấu hình (cache theo request). Lỗi CSDL → mặc định. */
export const getUiSettings = cache(async (): Promise<UiSettings> => {
  try {
    const row = await prisma.siteSetting.findUnique({ where: { key: KEY } });
    return merge(row?.value);
  } catch {
    return UI_DEFAULTS;
  }
});

export async function saveUiSettings(admin: Actor, input: UiSettings) {
  assertAdmin(admin);
  const value = uiSettingsSchema.parse(input);
  const before = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  await prisma.siteSetting.upsert({
    where: { key: KEY },
    create: { key: KEY, value, updatedById: admin.id },
    update: { value, updatedById: admin.id },
  });
  await audit({ actorId: admin.id, action: "ui.settings_saved", entityType: "SiteSetting", entityId: KEY, before: before?.value ?? null, after: value });
  return value;
}

export async function resetUiSettings(admin: Actor) {
  assertAdmin(admin);
  const before = await prisma.siteSetting.findUnique({ where: { key: KEY } });
  await prisma.siteSetting.deleteMany({ where: { key: KEY } });
  await audit({ actorId: admin.id, action: "ui.settings_reset", entityType: "SiteSetting", entityId: KEY, before: before?.value ?? null });
  return UI_DEFAULTS;
}

export async function uiSettingsMeta() {
  const row = await prisma.siteSetting.findUnique({ where: { key: KEY }, select: { updatedAt: true, updatedById: true } });
  if (!row) return null;
  const u = row.updatedById ? await prisma.user.findUnique({ where: { id: row.updatedById }, select: { fullName: true } }) : null;
  return { updatedAt: row.updatedAt, by: u?.fullName ?? null };
}
