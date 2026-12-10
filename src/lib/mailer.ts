import nodemailer from "nodemailer";
import { env } from "./env";
import { logger } from "./logger";

/**
 * Gửi email hệ thống. Cấu hình bằng biến môi trường (Railway → Variables):
 *  - MAIL_FROM            vd: "Thi đua – Khen thưởng <thiduakhenthuong@tanminhnhan.com.vn>"
 *  - RESEND_API_KEY       (khuyên dùng: gửi qua HTTPS, không bị chặn cổng SMTP trên Railway gói thấp), hoặc
 *  - SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS  (Google Workspace: smtp.gmail.com:587 + mật khẩu ứng dụng; M365: smtp.office365.com:587)
 */
export function mailConfigured() {
  return !!env.mail.from && (!!env.mail.resendKey || !!env.mail.smtpHost);
}

export async function sendMail(m: { to: string; subject: string; html: string; text: string }) {
  if (!mailConfigured()) throw new Error("MAIL_NOT_CONFIGURED");
  if (env.mail.resendKey) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${env.mail.resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.mail.from, to: [m.to], subject: m.subject, html: m.html, text: m.text }),
    });
    if (!r.ok) { logger.error("mail.resend_failed", { status: r.status, body: (await r.text()).slice(0, 300) }); throw new Error("MAIL_SEND_FAILED"); }
    return;
  }
  const t = nodemailer.createTransport({
    host: env.mail.smtpHost, port: env.mail.smtpPort, secure: env.mail.smtpPort === 465,
    auth: env.mail.smtpUser ? { user: env.mail.smtpUser, pass: env.mail.smtpPass } : undefined,
    connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  });
  try { await t.sendMail({ from: env.mail.from, to: m.to, subject: m.subject, html: m.html, text: m.text }); }
  catch (e) { logger.error("mail.smtp_failed", { err: e instanceof Error ? e.message : String(e) }); throw new Error("MAIL_SEND_FAILED"); }
}
