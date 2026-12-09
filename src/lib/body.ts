import { z } from "zod";
import { invalid } from "./errors";

export async function jsonBody<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw invalid("Dữ liệu gửi lên không phải JSON hợp lệ");
  }
  return schema.parse(raw);
}

/** Đọc 1 tệp từ form-data, chặn tệp quá lớn TRƯỚC khi nạp vào bộ nhớ (theo Content-Length) và sau khi đọc */
export async function formFile(req: Request, maxMB: number, field = "file"): Promise<File> {
  const max = maxMB * 1024 * 1024;
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > max + 64 * 1024) throw invalid(`File tối đa ${maxMB} MB`);
  let form: FormData;
  try { form = await req.formData(); } catch { throw invalid("Không đọc được tệp gửi lên"); }
  const file = form.get(field);
  if (!(file instanceof File)) throw invalid("Chưa chọn tệp");
  if (file.size > max) throw invalid(`File tối đa ${maxMB} MB`);
  return file;
}
