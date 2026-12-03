export type ErrorCode =
  | "UNAUTHENTICATED"
  | "MUST_CHANGE_PASSWORD"
  | "MFA_REQUIRED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "LOCKED";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHENTICATED: 401,
  MUST_CHANGE_PASSWORD: 403,
  MFA_REQUIRED: 403,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION: 400,
  CONFLICT: 409,
  RATE_LIMITED: 429,
  LOCKED: 423,
};

export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
  get status() {
    return STATUS[this.code];
  }
}

export const forbidden = (msg = "Bạn không có quyền thực hiện thao tác này") => new AppError("FORBIDDEN", msg);
export const notFound = (msg = "Không tìm thấy dữ liệu") => new AppError("NOT_FOUND", msg);
export const conflict = (msg = "Dữ liệu đã bị người khác thay đổi. Vui lòng tải lại trang.") => new AppError("CONFLICT", msg);
export const invalid = (msg: string, details?: unknown) => new AppError("VALIDATION", msg, details);
