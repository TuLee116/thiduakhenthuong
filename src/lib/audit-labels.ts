/**
 * Nhật ký thao tác dạng dễ đọc: mã thao tác → câu tiếng Việt, nhóm lọc, loại đối tượng, tên trường chi tiết.
 * Mã chưa có trong danh mục vẫn hiện (dạng gốc) — không mất thông tin.
 */
import { ADMIN_MODULES } from "@/config/admin-modules";
import { ROLE_LABEL, PERIOD_STATUS, EVAL_STATUS } from "./labels";

export const ACTION_LABEL: Record<string, string> = {
  // Đăng nhập & bảo mật
  "auth.login": "Đăng nhập", "auth.login_failed": "Đăng nhập sai", "auth.first_login": "Đăng nhập lần đầu (chỉ ID)",
  "auth.password_changed": "Tự đổi mật khẩu", "auth.password_reset": "Đặt lại mật khẩu qua liên kết email",
  "auth.reset_requested": "Yêu cầu đặt lại mật khẩu qua email", "auth.reset_requested_unknown": "Yêu cầu đặt lại mật khẩu (tài khoản không tồn tại)",
  "auth.login_requested": "Gửi yêu cầu cấp lại đăng nhập", "auth.login_request_approved": "Đồng ý cấp lại đăng nhập", "auth.login_request_rejected": "Từ chối cấp lại đăng nhập",
  "auth.mfa_enabled": "Bật xác thực 2 lớp (MFA)", "auth.mfa_verified": "Xác thực 2 lớp", "auth.mfa_backup_used": "Dùng mã dự phòng MFA", "auth.mfa_backup_regenerated": "Tạo lại mã dự phòng MFA",
  "setup.bad_token": "Khởi tạo hệ thống: sai mã",
  // Tài khoản
  "account.created_manual": "Tạo tài khoản", "account.profile_updated": "Sửa hồ sơ tài khoản", "account.roles_changed": "Đổi vai trò",
  "account.activated": "Mở khóa tài khoản", "account.deactivated": "Khóa tài khoản", "account.bulk_activated": "Mở khóa hàng loạt", "account.bulk_deactivated": "Khóa hàng loạt",
  "account.temp_issued": "Cấp mật khẩu tạm", "account.temp_reissued": "Cấp lại mật khẩu tạm", "account.bulk_temp_issued": "Cấp mật khẩu tạm hàng loạt",
  "account.sessions_revoked": "Đăng xuất tài khoản từ xa", "account.password_reset_first_login": "Reset mật khẩu (đăng nhập lại như lần đầu)", "account.login_unlocked": "Mở khóa đăng nhập (sai nhiều lần)",
  "account.evaluator_on": "Cho làm người đánh giá", "account.evaluator_off": "Bỏ khỏi người đánh giá", "account.work_projects": "Sửa công trình / kiêm nhiệm",
  "account.purged": "Xoá tài khoản", "account.bootstrap_admin": "Tạo chủ quản trị đầu tiên",
  "admin.grants_changed": "Cấp / đổi quyền quản trị", "leader.added": "Thêm thành viên Ban Lãnh đạo", "leader.removed": "Bỏ thành viên Ban Lãnh đạo",
  // Nhập dữ liệu, phân công
  "import.preview": "Xem trước file nhập CBNV", "import.commit": "Nhập danh sách CBNV", "import.update": "Cập nhật CBNV từ file", "import.export_users": "Xuất danh sách CBNV",
  "assign.imported": "Nhập phân công đánh giá", "assign.emails_filled": "Điền email CBNV từ file phân công", "assign.locked_absent": "Khoá CBNV không có trong file", "assign.user_set": "Sửa người đánh giá của CBNV",
  // Tổ chức
  "org.created": "Thêm đơn vị", "org.updated": "Sửa đơn vị", "org.deleted": "Xoá đơn vị", "org.reps_saved": "Đổi đại diện đơn vị (Cấp 1)", "org.sites_imported": "Nhập danh sách cụm / công trình",
  "site.cluster_kpi_set": "Chọn cụm chấm KPI tập thể",
  // Đợt xét
  "period.created": "Tạo đợt xét", "period.updated": "Sửa thông tin đợt", "period.opened": "Mở đợt", "period.paused": "Tạm dừng đợt", "period.resumed": "Tiếp tục đợt",
  "period.closed": "Đóng nộp", "period.admin_finalized": "Quản trị chốt thay", "period.published": "Công bố kết quả", "period.deleted": "Xoá đợt", "period.deleted_permanently": "Xoá vĩnh viễn đợt",
  "period.site_kpi_saved": "Chọn mẫu KPI cụm cho đợt", "period.bch_kpi_saved": "Chọn mẫu KPI cá nhân cho đợt", "period.block_kpi_saved": "Chọn mẫu KPI khối cho đợt", "period.essay_saved": "Chọn mẫu phiếu tự luận cho đợt",
  // Mẫu KPI
  "bch.titles_mapped": "Gắn chức vụ với chức danh KPI", "bch.titles_bound": "Gắn chức danh KPI", "essay.template_created": "Tạo mẫu phiếu tự luận", "essay.template_updated": "Sửa mẫu phiếu tự luận", "essay.template_deleted": "Xoá mẫu phiếu tự luận",
  // Đề xuất khen thưởng
  "proposal.bch_created": "Tạo phiếu KPI cá nhân (đề xuất)", "proposal.bch_withdrawn": "Bỏ đề xuất (xoá phiếu KPI cá nhân)", "proposal.bch_purged": "BKS / quản trị xoá phiếu KPI cá nhân để làm lại",
  "proposal.essay_created": "Tạo phiếu tự luận (đề xuất)", "proposal.essay_withdrawn": "Bỏ đề xuất (xoá phiếu tự luận)",
  "nomination.moved_unit": "Chuyển đề xuất sang cụm / Khối mới", "nomination.added": "Chọn CBNV vào BTH đề xuất", "nomination.removed": "Bỏ CBNV khỏi BTH đề xuất", "nomination.submitted": "Gửi BTH đề xuất lên BKS", "nomination.returned": "Trả lại BTH đề xuất",
  "nomination.reviewed": "Cấp 2 – BKS ghi ý kiến BTH", "nomination.finalReviewed": "Cấp 3 – Lãnh đạo ghi ý kiến BTH", "nomination.forwarded": "BKS chuyển BTH lên Lãnh đạo", "nomination.finalized": "Lãnh đạo chốt BTH", "period.block_kpi_filled": "Tự thêm phiếu KPI Khối còn thiếu", "nomination.purged": "BKS xoá người khỏi BTH đề xuất", "nomination.awards_saved": "Sửa danh mục danh hiệu đề xuất", "nomination.limit": "Đặt giới hạn đề xuất", "nomination.limit.rules": "Đặt quy tắc giới hạn đề xuất",
  "award.custom_created": "Thêm giải bổ sung", "award.custom_updated": "Sửa giải bổ sung", "award.custom_deleted": "Xoá giải bổ sung",
  // Phiếu KPI cụm
  "attachment.uploaded": "Đính kèm tài liệu PDF",
  "sitekpi.submitted": "Gửi phiếu KPI cụm", "sitekpi.checked": "BKS duyệt phiếu KPI cụm", "sitekpi.returned": "Trả lại phiếu KPI cụm", "sitekpi.finalized": "Chốt phiếu KPI cụm", "sitekpi.reopened": "Mở lại phiếu KPI cụm",
  "sitekpi.reset": "Đánh giá lại từ đầu phiếu KPI cụm", "sitekpi.exported": "Xuất Excel phiếu KPI cụm", "sitekpi.target_set": "Nhập Thông tin cụm (target)", "sitekpi.target_exported": "Xuất Excel Thông tin cụm",
  "sitekpi.test_filled": "Nạp dữ liệu thử KPI cụm", "sitekpi.test_reverted": "Xoá dữ liệu thử KPI cụm",
  // Phiếu KPI cá nhân
  "bch.submitted": "Gửi phiếu KPI cá nhân", "bch.forwarded": "Chuyển phiếu KPI cá nhân lên cấp trên", "bch.returned": "Trả lại phiếu KPI cá nhân", "bch.returned_to_bks": "Lãnh đạo trả phiếu KPI cá nhân về BKS",
  "bch.finalized": "Chốt phiếu KPI cá nhân", "bch.reopened": "Mở lại phiếu KPI cá nhân", "bch.dkkc_saved": "Lưu điều kiện khen chung", "bch.exported": "Xuất Excel KPI cá nhân", "bch.sheet.exported": "Xuất Excel phiếu KPI cá nhân",
  // Phiếu KPI khối
  "blockkpi.submitted": "Gửi phiếu KPI khối", "blockkpi.forwarded": "Chuyển phiếu KPI khối lên cấp trên", "blockkpi.returned": "Trả lại phiếu KPI khối", "blockkpi.finalized": "Chốt phiếu KPI khối", "blockkpi.reopened": "Mở lại phiếu KPI khối",
  // Phiếu tự luận
  "essay.submitted": "Gửi phiếu tự luận", "essay.forwarded": "Chuyển phiếu tự luận lên cấp trên", "essay.returned": "Trả lại phiếu tự luận", "essay.returned_to_bks": "Lãnh đạo trả phiếu tự luận về BKS",
  "essay.finalized": "Chốt phiếu tự luận", "essay.reopened": "Mở lại phiếu tự luận",
  // Bình chọn
  "vote.created": "Tạo cuộc bình chọn", "vote.open": "Mở bình chọn", "vote.close": "Đóng bình chọn", "vote.reopen": "Mở lại bình chọn", "vote.draft": "Đưa bình chọn về nháp (xoá phiếu đã bầu)", "vote.config_saved": "Lưu cấu hình bình chọn", "vote.voter_added": "Thêm người bình chọn (phát sinh)", "vote.deleted": "Xoá cuộc bình chọn", "vote.ballot_submitted": "Gửi phiếu bình chọn",
  // Hệ thống
  "ui.settings_saved": "Lưu giao diện", "ui.settings_reset": "Khôi phục giao diện mặc định",
  "simulation.started": "Chạy mô phỏng đợt xét", "simulation.finished": "Mô phỏng hoàn tất", "simulation.cleaned": "Xoá dữ liệu mô phỏng",
};
/** Thao tác có thêm phần đuôi (vd vote.opened, period.x) */
const PREFIX_LABEL: Record<string, string> = { vote: "Bình chọn", period: "Đợt xét", report: "Báo cáo", legacy: "Dữ liệu luồng cũ" };

/** Nhóm lọc ở trang Nhật ký (theo đầu mã thao tác) */
export const ACTION_GROUPS: { key: string; label: string }[] = [
  { key: "auth", label: "Đăng nhập & bảo mật" }, { key: "account", label: "Tài khoản" }, { key: "admin", label: "Phân quyền quản trị" }, { key: "leader", label: "Ban Lãnh đạo" },
  { key: "import", label: "Nhập danh sách CBNV" }, { key: "assign", label: "Phân công đánh giá" }, { key: "org", label: "Tổ chức, cụm công trình" },
  { key: "period", label: "Đợt xét" }, { key: "nomination", label: "BTH đề xuất khen thưởng" }, { key: "proposal", label: "Tạo / xoá phiếu đề xuất" },
  { key: "sitekpi", label: "Phiếu KPI cụm" }, { key: "bch", label: "Phiếu KPI cá nhân" }, { key: "blockkpi", label: "Phiếu KPI khối" }, { key: "essay", label: "Phiếu tự luận" },
  { key: "vote", label: "Bình chọn" }, { key: "award", label: "Giải bổ sung" }, { key: "ui", label: "Giao diện" }, { key: "simulation", label: "Mô phỏng" },
];

export function actionLabel(code: string) {
  if (ACTION_LABEL[code]) return ACTION_LABEL[code];
  const p = code.split(".")[0];
  return PREFIX_LABEL[p] ? `${PREFIX_LABEL[p]}: ${code.slice(p.length + 1).replace(/_/g, " ")}` : code;
}
/** Màu nhóm: đỏ = xoá / khoá / thất bại · vàng = trả lại / tạm dừng · xanh = tạo / chốt / đồng ý */
export function actionTone(code: string) {
  if (/fail|deleted|purged|deactivated|withdrawn|removed|rejected|bad_token|reset$/.test(code)) return "al-red";
  if (/returned|paused|reopened|temp_|reset_first/.test(code)) return "al-amber";
  if (/created|finalized|published|approved|opened|submitted|added|activated|enabled/.test(code)) return "al-green";
  return "";
}

export const ENTITY_LABEL: Record<string, string> = {
  User: "Tài khoản", Period: "Đợt xét", BchKpiSheet: "Phiếu KPI cá nhân", SiteKpiSheet: "Phiếu KPI cụm", BlockKpiSheet: "Phiếu KPI khối", EssaySheet: "Phiếu tự luận",
  VoteCampaign: "Cuộc bình chọn", Nomination: "Dòng BTH đề xuất", NominationList: "BTH đề xuất", CustomAward: "Giải bổ sung", Site: "Cụm công trình", Block: "Khối", Department: "Phòng ban",
  ImportBatch: "Lần nhập file", LoginRequest: "Yêu cầu cấp lại đăng nhập", EssayTemplate: "Mẫu phiếu tự luận", BchKpiTemplate: "Mẫu KPI cá nhân", SiteKpiTemplate: "Mẫu KPI cụm",
  Position: "Chức vụ", EvalAssign: "Phân công đánh giá", SiteSetting: "Cài đặt", System: "Hệ thống", LoginThrottle: "Khoá đăng nhập",
};

/** Tên trường ở phần chi tiết (trước / sau) */
export const FIELD_LABEL: Record<string, string> = {
  status: "Trạng thái", name: "Tên", fullName: "Họ tên", email: "Email", code: "Mã", userId: "CBNV", userIds: "Danh sách CBNV", users: "CBNV", accounts: "Tài khoản",
  roles: "Vai trò", modules: "Quyền quản trị", active: "Đang hoạt động", reason: "Lý do", note: "Ghi chú", paused: "Tạm dừng", period: "Đợt", periodId: "Đợt",
  templateId: "Mẫu", rows: "Số dòng", count: "Số lượng", sheets: "Số phiếu", parts: "Số phần (kiêm nhiệm)", entries: "Số liệu đã nhập", hadData: "Đã có số liệu",
  unitType: "Loại đơn vị", unitId: "Đơn vị", units: "Đơn vị", unit: "Đơn vị", stage: "Bước", siteId: "Cụm", priority: "Ưu tiên", award: "Danh hiệu", items: "Danh mục",
  weights: "Trọng số", weight: "Trọng số", until: "Hiệu lực đến", expires: "Hết hạn", titleNo: "Chức danh KPI", rules: "Quy tắc", on: "Bật", off: "Tắt", created: "Tạo mới",
  updated: "Cập nhật", file: "File", kind: "Loại", maxPeople: "Số người tối đa", awardCaps: "Suất từng danh hiệu", gradeCaps: "Theo cấp bậc", positionId: "Chức vụ", gradeId: "Cấp bậc", departmentId: "Phòng ban",
  evaluator: "Người đánh giá", projects: "Công trình", emails: "Email", changes: "Thay đổi", nominations: "Dòng BTH", assessorId: "Người chấm", via: "Cách thức",
  startDate: "Ngày bắt đầu", endDate: "Ngày kết thúc", submitDeadline: "Hạn nộp", isDemo: "Dữ liệu mô phỏng", siteKpiSheets: "Phiếu KPI cụm được tạo", blockKpiSheets: "Phiếu KPI khối được tạo",
  bchKpiSheets: "Phiếu KPI cá nhân được tạo", individualId: "Mẫu tự luận cá nhân", identifier: "ID đăng nhập", ip: "Địa chỉ IP", plans: "Kế hoạch", ballots: "Số phiếu bầu",
  clusters: "Cụm", sheetsUpdated: "Phiếu cập nhật", renamed: "Đổi tên", retiredCodes: "Cụm ngưng", droppedSheets: "Phiếu bị xoá", dropData: "Xoá cả số liệu", archive: "Lưu trữ",
  replace: "Thay bản cũ", input: "Số liệu", from: "Từ", key: "Khoá", essay: "Phiếu tự luận", bch: "Phiếu KPI cá nhân", siteKpi: "Phiếu KPI cụm", version: "Phiên bản",
};
/** Tên trường riêng theo thao tác (cùng tên trường nhưng nghĩa khác) */
const ACTION_FIELD: Record<string, Record<string, string>> = {
  "period.essay_saved": { unitId: "Mẫu tự luận tập thể" },
  "auth.login_failed": { code: "ID đăng nhập đã nhập" },
  "org.reps_saved": { userIds: "Đại diện (Cấp 1)" },
};
export const fieldLabel = (action: string, key: string) => ACTION_FIELD[action]?.[key] ?? FIELD_LABEL[key] ?? key;

const MODULE_LABEL = Object.fromEntries(ADMIN_MODULES.map((m) => [m.key, m.label])) as Record<string, string>;
const STATUS_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.entries(PERIOD_STATUS).map(([k, v]) => [k, v.label])),
  ...Object.fromEntries(Object.entries(EVAL_STATUS).map(([k, v]) => [k, v.label])),
  SUBMITTED: "Đã gửi BKS", UNIT: "Tập thể", INDIVIDUAL: "Cá nhân", RETURNED: "Trả lại", APPROVED: "Đã đồng ý", REJECTED: "Từ chối", PENDING: "Đang chờ", SITE: "Công trình", BLOCK: "Phòng/Ban",
};

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
/** Giá trị → chữ dễ đọc (vai trò, quyền, trạng thái, ngày giờ, có/không, danh sách) */
export function fmtValue(key: string, v: unknown, names: Map<string, string>): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return v ? "Có" : "Không";
  if (Array.isArray(v)) {
    if (!v.length) return "(trống)";
    if (v.every((x) => typeof x !== "object")) return v.map((x) => fmtValue(key, x, names)).join(", ");
    return `${v.length} mục`;
  }
  if (typeof v === "object") {
    const e = Object.entries(v as Record<string, unknown>);
    if (!e.length) return "(trống)";
    if (e.length <= 6 && e.every(([, x]) => x === null || typeof x !== "object")) return e.map(([k, x]) => `${FIELD_LABEL[k] ?? k}: ${fmtValue(k, x, names)}`).join(" · ");
    return `${e.length} mục`;
  }
  const s = String(v);
  if (key === "roles" && s in ROLE_LABEL) return ROLE_LABEL[s as keyof typeof ROLE_LABEL];
  if (key === "modules" && MODULE_LABEL[s]) return MODULE_LABEL[s];
  if (STATUS_LABEL[s]) return STATUS_LABEL[s];
  if (names.has(s)) return names.get(s)!;
  if (ISO.test(s)) { const d = new Date(s); if (!isNaN(+d)) return d.toLocaleString("vi-VN"); }
  return s.length > 160 ? `${s.slice(0, 160)}…` : s;
}

const same = (x: unknown, y: unknown) => {
  // Danh sách chỉ khác thứ tự (vd vai trò) = không đổi
  if (Array.isArray(x) && Array.isArray(y) && x.every((v) => typeof v !== "object") && y.every((v) => typeof v !== "object")) return x.length === y.length && x.every((v) => y.includes(v));
  return JSON.stringify(x) === JSON.stringify(y);
};
/** Danh sách thay đổi: chỉ ra phần thêm / bỏ */
export function listChange(key: string, x: unknown, y: unknown, names: Map<string, string>) {
  if (!Array.isArray(x) || !Array.isArray(y) || ![...x, ...y].every((v) => typeof v !== "object")) return null;
  const add = y.filter((v) => !x.includes(v)), del = x.filter((v) => !y.includes(v));
  return [add.length ? `Thêm: ${fmtValue(key, add, names)}` : "", del.length ? `Bỏ: ${fmtValue(key, del, names)}` : ""].filter(Boolean).join(" · ");
}
/** Dòng chi tiết: trường thay đổi (trước → sau); trường chỉ có ở một phía vẫn hiện */
export function diffRows(before: unknown, after: unknown, action = "") {
  const obj = (x: unknown) => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : x === null || x === undefined ? {} : { "giá trị": x });
  const b = obj(before), a = obj(after);
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])];
  return keys.filter((k) => !same(b[k], a[k]) || !(k in b) || !(k in a))
    .map((k) => ({ key: k, label: fieldLabel(action, k), before: k in b ? b[k] : undefined, after: k in a ? a[k] : undefined, both: k in b && k in a }));
}
/** Mã id trong giá trị (để tra tên) */
export function collectIds(x: unknown, out: Set<string> = new Set()) {
  if (typeof x === "string" && /^c[a-z0-9]{20,}$/.test(x)) out.add(x);
  else if (Array.isArray(x)) x.forEach((y) => collectIds(y, out));
  else if (x && typeof x === "object") Object.values(x).forEach((y) => collectIds(y, out));
  return out;
}
