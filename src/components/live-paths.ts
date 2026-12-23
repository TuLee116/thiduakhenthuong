/** Trang danh sách / báo cáo: tự cập nhật khi có số liệu mới. KHÔNG gồm trang phiếu đang nhập (…/[id]) và trang Quản trị. */
const LIVE = /^\/(tong-quan|bao-cao(\/[\w-]+)?|(kpi-cum|kpi-khoi|kpi-bch)(\/tong-hop)?|phieu-tu-luan|binh-chon|ban-lanh-dao)$/;
/** Trang được tải sẵn trước khi bấm. Trang phiếu [id] luôn lấy mới từ máy chủ để không sửa trên số liệu cũ. */
const AHEAD = /^\/(huong-dan|yeu-cau-dang-nhap|quan-tri(\/(to-chuc|tai-khoan|dot-xet|tieu-chi|binh-chon))?)$/;

export const isLive = (path: string) => LIVE.test(path);
export const canPrefetch = (path: string) => LIVE.test(path) || AHEAD.test(path);

/** So 2 nhịp "boot.n": own = chỉ do chính thao tác vừa gửi, other = có người khác thay đổi */
export function pulseDiff(known: string | null, next: string): "same" | "own" | "other" {
  if (known === null || known === next) return "same";
  const [b0, n0] = known.split("."), [b1, n1] = next.split(".");
  return b0 === b1 && Number(n1) === Number(n0) + 1 ? "own" : "other";
}
