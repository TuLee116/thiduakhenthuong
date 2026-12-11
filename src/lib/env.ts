/** Đọc biến bật/tắt: chấp nhận true/TRUE/True/1/yes (tránh tắt nhầm do viết hoa). */
export const flag = (v: string | undefined) => ["true", "1", "yes"].includes((v ?? "").trim().toLowerCase());

export const env = {
  appEnv: process.env.APP_ENV ?? "staging",
  appUrl: process.env.APP_URL ?? "",
  sessionIdleHours: Number(process.env.SESSION_IDLE_HOURS ?? 8),
  sessionMaxHours: Number(process.env.SESSION_MAX_HOURS ?? 24),
  tempPasswordHours: Number(process.env.TEMP_PASSWORD_HOURS ?? 72),
  adminMfaRequired: flag(process.env.ADMIN_MFA_REQUIRED),
  evidenceMaxMb: Number(process.env.EVIDENCE_MAX_MB ?? 10),
  evidenceUrlTtl: Number(process.env.EVIDENCE_URL_TTL_SECONDS ?? 60),
  isProd: process.env.NODE_ENV === "production",
  /** Đuôi email công ty mặc định: nhập "test" → test@<đuôi> */
  /** Gửi email (quên mật khẩu): ưu tiên API Resend (chạy được trên mọi gói Railway), không có thì SMTP */
  mail: {
    from: process.env.MAIL_FROM?.trim() || "",
    resendKey: process.env.RESEND_API_KEY?.trim() || "",
    smtpHost: process.env.SMTP_HOST?.trim() || "",
    smtpPort: Number(process.env.SMTP_PORT ?? 587),
    smtpUser: process.env.SMTP_USER?.trim() || "",
    smtpPass: process.env.SMTP_PASS ?? "",
  },
  /** Kho GitHub RIÊNG (private) lưu bản sao dữ liệu bị quản trị xoá — vd "tanminhnhan/tdkt-luu-tru" */
  archive: {
    repo: process.env.ARCHIVE_GITHUB_REPO?.trim() || "",
    token: process.env.ARCHIVE_GITHUB_TOKEN?.trim() || "",
    branch: process.env.ARCHIVE_GITHUB_BRANCH?.trim() || "main",
  },
  companyDomain: (process.env.COMPANY_EMAIL_DOMAIN?.trim().replace(/^@/, "") || "tanminhnhan.com.vn").toLowerCase(),
};
