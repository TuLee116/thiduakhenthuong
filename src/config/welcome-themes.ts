export type WelcomeThemeId =
  | "swiss-grid"
  | "executive-navy"
  | "studio-warm"
  | "frosted-glass"
  | "midnight-steel"
  | "blueprint-indigo"
  | "editorial-monograph"
  | "emerald-craft"
  | "heritage-crimson"
  | "asymmetric-split"
  | "navy-teal";

export interface WelcomeThemePreset {
  id: WelcomeThemeId;
  code: string;
  name: string;
  category: string;
  tagline: string;
  swatches: [string, string, string, string];
  choicesLayout?: "column" | "row";
  indexedChoices?: boolean;
  darkPreferred?: boolean;
}

export const DEFAULT_WELCOME_THEME: WelcomeThemeId = "navy-teal";

export const WELCOME_THEMES: WelcomeThemePreset[] = [
  {
    id: "swiss-grid",
    code: "01",
    name: "Kiến Trúc Tối Giản",
    category: "Chính thức · Sáng sạch",
    tagline: "Đường kẻ mảnh sắc nét, bỏ khung bọc lồng nhau, tôn vinh phân cấp chữ và ảnh công trình cân xứng.",
    swatches: ["#f8fafc", "#ffffff", "#1d4ed8", "#0f172a"],
    choicesLayout: "column",
  },
  {
    id: "executive-navy",
    code: "02",
    name: "Navy Điều Hành",
    category: "Ban điều hành · Trang trọng",
    tagline: "Tông xanh Navy chủ đạo của Tân Minh Nhân kết hợp điểm nhấn đỏ thương hiệu tiết chế và khung ảnh trầm sang trọng.",
    swatches: ["#f4f7fb", "#ffffff", "#1e3a8a", "#dc2626"],
    choicesLayout: "column",
  },
  {
    id: "studio-warm",
    code: "03",
    name: "Xưởng Thiết Kế Sáng",
    category: "Kiến trúc · Tinh tế",
    tagline: "Nền trắng ngà ấm dịu kết hợp sắc đồng hổ phách, khung ảnh có bo lề phòng trưng bày tạo chiều sâu thư thái.",
    swatches: ["#faf8f5", "#ffffff", "#b45309", "#1c1917"],
    choicesLayout: "column",
  },
  {
    id: "frosted-glass",
    code: "04",
    name: "Bề Mặt Kính Hiện Đại",
    category: "Không gian số · Mềm mại",
    tagline: "Nền chuyển sắc xanh băng nhẹ, thẻ chọn kính mờ một lớp liền khối và nút chuyển mượt trong 180ms.",
    swatches: ["#eef5fc", "#ffffff", "#2563eb", "#0284c7"],
    choicesLayout: "column",
  },
  {
    id: "midnight-steel",
    code: "05",
    name: "Đêm Công Trường",
    category: "Giao diện tối · Đẳng cấp",
    tagline: "Nền Obsidian tối sâu kết hợp xanh thép sáng rõ nét, tối ưu hiển thị ban đêm và giữ tương phản cao.",
    swatches: ["#0b1220", "#131f32", "#38bdf8", "#e2e8f0"],
    choicesLayout: "column",
    darkPreferred: true,
  },
  {
    id: "blueprint-indigo",
    code: "06",
    name: "Bản Vẽ Kỹ Thuật",
    category: "Xây dựng · Kết cấu",
    tagline: "Lấy cảm hứng từ bản vẽ Blueprint ngành xây dựng với lưới kỹ thuật mờ ở khung phải và sắc Indigo chuẩn mực.",
    swatches: ["#f3f6fc", "#ffffff", "#3730a3", "#1e40af"],
    choicesLayout: "column",
  },
  {
    id: "editorial-monograph",
    code: "07",
    name: "Tạp Chí Doanh Nghiệp",
    category: "Biên tập · Cổ điển mới",
    tagline: "Đánh số biên tập 01 / 02 thay thế khung biểu tượng lặp lại, tập trung hoàn toàn vào tỷ lệ chữ và khoảng thở.",
    swatches: ["#ffffff", "#f8fafc", "#0f172a", "#2563eb"],
    choicesLayout: "column",
    indexedChoices: true,
  },
  {
    id: "emerald-craft",
    code: "08",
    name: "Ngọc Lục Bảo Bền Vững",
    category: "Phát triển xanh · Điềm tĩnh",
    tagline: "Bảng màu xanh ngọc trầm kết hợp xám đá dịu, mang lại cảm giác tin cậy, cân bằng và chuyên nghiệp.",
    swatches: ["#f4f8f7", "#ffffff", "#0f766e", "#0f172a"],
    choicesLayout: "column",
  },
  {
    id: "heritage-crimson",
    code: "09",
    name: "Đỏ Bản Sắc 15 Năm",
    category: "Thương hiệu TMN · Nổi bật",
    tagline: "Tôn vinh sắc đỏ logo Tân Minh Nhân đúng tỷ lệ 10% tại điểm nhấn chính, giữ 90% nền trung tính sạch sẽ.",
    swatches: ["#f9fafb", "#ffffff", "#dc2626", "#1e293b"],
    choicesLayout: "column",
  },
  {
    id: "asymmetric-split",
    code: "10",
    name: "Chia Đôi Cân Bằng Ngang",
    category: "Hiện đại · Tối ưu màn hình",
    tagline: "Hai thẻ khối làm việc xếp ngang song song giúp toàn bộ thông tin nằm gọn trong một khung nhìn desktop 1440px.",
    swatches: ["#f6f8fc", "#ffffff", "#1d4ed8", "#14b8a6"],
    choicesLayout: "row",
  },
  {
    id: "navy-teal",
    code: "11",
    name: "Navy · Teal (theo Quản trị tài chính)",
    category: "Mặc định · Đồng bộ hệ thống",
    tagline: "Nền chuyển sắc Navy → Teal, thẻ trắng ở giữa, nút gradient — cùng bảng màu với trang đăng nhập và khu vực làm việc.",
    swatches: ["#13264a", "#ffffff", "#1f3a6e", "#0fa3a3"],
    choicesLayout: "column",
  },
];

const THEME_MAP = new Map(WELCOME_THEMES.map((t) => [t.id, t]));
const CODE_MAP = new Map(WELCOME_THEMES.map((t) => [t.code, t]));

export function resolveWelcomeTheme(raw?: string | null): WelcomeThemePreset {
  if (!raw) return THEME_MAP.get(DEFAULT_WELCOME_THEME)!;
  const trimmed = raw.trim().toLowerCase();
  return THEME_MAP.get(trimmed as WelcomeThemeId) ?? CODE_MAP.get(trimmed.padStart(2, "0")) ?? THEME_MAP.get(DEFAULT_WELCOME_THEME)!;
}
