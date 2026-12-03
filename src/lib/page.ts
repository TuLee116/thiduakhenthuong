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
