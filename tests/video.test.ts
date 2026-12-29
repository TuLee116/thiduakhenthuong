import { describe, expect, it } from "vitest";
import { parseVideo } from "@/lib/video";
import { UI_DEFAULTS, getUiSettings, saveUiSettings, uiSettingsSchema } from "@/server/services/ui-settings";
import { actorOf, buildFixture } from "./helpers";

describe("Video trang đăng nhập do quản trị đặt", () => {
  it("nhận mọi dạng link YouTube và tệp video https; từ chối link khác", () => {
    for (const l of ["https://youtu.be/hMzCe-VkeyU?si=abc", "youtube.com/watch?v=hMzCe-VkeyU&t=10s", "https://m.youtube.com/watch?app=desktop&v=hMzCe-VkeyU", "https://www.youtube.com/shorts/hMzCe-VkeyU", "https://www.youtube.com/live/hMzCe-VkeyU", "https://www.youtube.com/embed/hMzCe-VkeyU"])
      expect(parseVideo(l)).toEqual({ kind: "youtube", id: "hMzCe-VkeyU" });
    expect(parseVideo("https://cdn.example.com/a/gioi-thieu.MP4?x=1")).toEqual({ kind: "file", url: "https://cdn.example.com/a/gioi-thieu.MP4?x=1" });
    for (const l of ["", "abc", "javascript:alert(1)//.mp4", "http://a.com/x.mp4", "https://drive.google.com/file/d/1/view", "https://youtube.com/@kenh", "https://youtube.com.evil.com/watch?v=hMzCe-VkeyU", "data:video/mp4;base64,AA"])
      expect(parseVideo(l)).toBeNull();
  });
  it("lưu, ẩn được; link sai bị chặn; cấu hình cũ chưa có mục video vẫn hiện video hiện tại", async () => {
    const f = await buildFixture({ open: false });
    const login = (video: string) => ({ ...UI_DEFAULTS, login: { ...UI_DEFAULTS.login, video } });
    expect((await saveUiSettings(f.adminA, login("https://youtu.be/aaaaaaaaaaa"))).login.video).toBe("https://youtu.be/aaaaaaaaaaa");
    expect((await saveUiSettings(f.adminA, login(""))).login.video).toBe("");
    expect(uiSettingsSchema.safeParse(login("https://drive.google.com/x")).success).toBe(false);
    await expect(saveUiSettings(await actorOf(f.cht), login(""))).rejects.toThrow();
    const { prisma } = await import("@/lib/db");
    const { video: _v, ...old } = UI_DEFAULTS.login; void _v;
    await prisma.siteSetting.update({ where: { key: "ui" }, data: { value: { ...UI_DEFAULTS, login: { ...old, heading: "Tiêu đề cũ" } } } });
    const u = await getUiSettings();
    expect([u.login.heading, u.login.video]).toEqual(["Tiêu đề cũ", UI_DEFAULTS.login.video]);
  });
});
