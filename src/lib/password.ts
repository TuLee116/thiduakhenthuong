import { hash, verify } from "@node-rs/argon2";
import { randomInt } from "crypto";
import { invalid } from "./errors";

// Argon2id (algorithm = 2) — tham số theo khuyến nghị OWASP
const OPTS = { algorithm: 2 as const, memoryCost: 19456, timeCost: 2, parallelism: 1 };

export function hashPassword(pw: string) {
  return hash(pw, OPTS);
}

export async function verifyPassword(hashStr: string, pw: string) {
  try {
    return await verify(hashStr, pw);
  } catch {
    return false;
  }
}

/** Băm giả để thời gian phản hồi đồng đều khi tài khoản không tồn tại */
let dummy: string | null = null;
export async function dummyVerify(pw: string) {
  dummy ??= await hashPassword("dummy-password-for-timing");
  await verifyPassword(dummy, pw);
}

// Bỏ ký tự dễ nhầm: 0 O o 1 l I
const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
export function generateTempPassword(len = 12) {
  let s = "";
  for (let i = 0; i < len; i++) s += ALPHA[randomInt(ALPHA.length)];
  return s;
}

/** Độ dài tối thiểu mật khẩu người dùng tự đặt */
export const PASSWORD_MIN = 8;

export function validateNewPassword(pw: string, code: string) {
  if (pw.length < PASSWORD_MIN) throw invalid(`Mật khẩu tối thiểu ${PASSWORD_MIN} ký tự`);
  if (pw.length > 128) throw invalid("Mật khẩu tối đa 128 ký tự");
  const missing = [
    !/[a-z]/.test(pw) && "chữ thường",
    !/[A-Z]/.test(pw) && "chữ hoa",
    !/\d/.test(pw) && "số",
    !/[^A-Za-z0-9]/.test(pw) && "ký tự đặc biệt",
  ].filter(Boolean);
  if (missing.length) throw invalid(`Mật khẩu phải có đủ chữ thường, chữ hoa, số và ký tự đặc biệt (còn thiếu: ${missing.join(", ")})`);
  if (code.length >= 3 && pw.toLowerCase().includes(code.toLowerCase())) throw invalid("Mật khẩu không được chứa tên đăng nhập / email");
}
