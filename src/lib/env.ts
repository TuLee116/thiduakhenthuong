export const env = {
  appEnv: process.env.APP_ENV ?? "staging",
  appUrl: process.env.APP_URL ?? "",
  sessionIdleHours: Number(process.env.SESSION_IDLE_HOURS ?? 8),
  sessionMaxHours: Number(process.env.SESSION_MAX_HOURS ?? 24),
  tempPasswordHours: Number(process.env.TEMP_PASSWORD_HOURS ?? 72),
  adminMfaRequired: process.env.ADMIN_MFA_REQUIRED === "true",
  evidenceMaxMb: Number(process.env.EVIDENCE_MAX_MB ?? 10),
  evidenceUrlTtl: Number(process.env.EVIDENCE_URL_TTL_SECONDS ?? 60),
  isProd: process.env.NODE_ENV === "production",
  /** Đuôi email công ty mặc định: nhập "test" → test@<đuôi> */
  companyDomain: (process.env.COMPANY_EMAIL_DOMAIN?.trim().replace(/^@/, "") || "tanminhnhan.com.vn").toLowerCase(),
};
