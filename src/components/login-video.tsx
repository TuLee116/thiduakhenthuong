import { parseVideo } from "@/lib/video";

/** Khung video 16:9 ở trang đăng nhập (dùng chung cho trang thật và khung xem trước của quản trị) */
export function LoginVideo({ link }: { link: string }) {
  const v = parseVideo(link);
  if (!v) return null;
  const title = "Video giới thiệu hệ thống Thi đua – Khen thưởng";
  return (
    <div className="auth-video">
      {v.kind === "youtube"
        ? <iframe key={v.id} src={`https://www.youtube-nocookie.com/embed/${v.id}?rel=0&modestbranding=1&playsinline=1`} title={title} loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowFullScreen />
        : <video key={v.url} src={v.url} title={title} controls playsInline preload="metadata" />}
    </div>
  );
}
