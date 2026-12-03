import { env } from "./env";

/**
 * Chuẩn hóa email: bỏ khoảng trắng, chữ thường; chỉ có tiền tố (không có "@") → thêm đuôi công ty mặc định.
 *   "Test" → "test@tanminhnhan.com.vn";  "A@Khac.vn" → "a@khac.vn";  "" → ""
 */
export function normalizeEmail(input: string | null | undefined, domain = env.companyDomain) {
  const t = (input ?? "").trim().toLowerCase();
  if (!t) return "";
  return t.includes("@") ? t : `${t}@${domain}`;
}

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ID đăng nhập hiển thị: bỏ đuôi công ty mặc định (test@tanminhnhan.com.vn → test) */
export function loginId(email: string | null | undefined, domain = env.companyDomain) {
  if (!email) return "";
  const suffix = `@${domain}`;
  return email.endsWith(suffix) ? email.slice(0, -suffix.length) : email;
}
