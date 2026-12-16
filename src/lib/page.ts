import { notFound, redirect } from "next/navigation";
import { AppError } from "./errors";

/** Chuyển lỗi nghiệp vụ thành phản hồi trang phù hợp */
export async function guard<T>(p: Promise<T>): Promise<T> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof AppError) {
      if (e.code === "NOT_FOUND") notFound();
      if (e.code === "UNAUTHENTICATED") redirect("/dang-nhap");
      if (e.code === "MUST_CHANGE_PASSWORD") redirect("/doi-mat-khau");
      if (e.code === "MFA_REQUIRED") redirect("/xac-thuc-mfa");
    }
    throw e;
  }
}

/** Trang phiếu: không có quyền xem → null (trang hiện màn "Chưa được cấp quyền" thay cho lỗi hệ thống) */
export const viewOrDenied = <T,>(p: Promise<T>) => adminPage(p);

/**
 * Trang Quản trị: không đủ quyền → null (layout Quản trị đã hiện màn "Chưa được cấp quyền"),
 * tránh ném lỗi làm server ghi nhận lỗi 500. Hết phiên / cần MFA → chuyển trang như guard.
 */
export async function adminPage<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await guard(p);
  } catch (e) {
    if (e instanceof AppError && e.code === "FORBIDDEN") return null;
    throw e;
  }
}
