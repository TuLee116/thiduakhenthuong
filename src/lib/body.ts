import { z } from "zod";
import { invalid } from "./errors";

export async function jsonBody<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<z.infer<T>> {
  // Chặn thân JSON quá lớn (làm tràn bộ nhớ) — trước khi đọc (Content-Length) và sau khi đọc
  const MAX = 2 * 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > MAX) throw invalid("Dữ liệu gửi lên quá lớn (tối đa 2 MB)");
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX) throw new Error("too large");
    raw = JSON.parse(text);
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

/** Như formFile, kèm các trường chữ khác của form (tối đa 1000 ký tự mỗi trường) */
export async function formFileAndFields(req: Request, maxMB: number, field = "file"): Promise<{ file: File; fields: Record<string, string> }> {
  const max = maxMB * 1024 * 1024;
  if (Number(req.headers.get("content-length") ?? 0) > max + 64 * 1024) throw invalid(`File tối đa ${maxMB} MB`);
  let form: FormData;
  try { form = await req.formData(); } catch { throw invalid("Không đọc được tệp gửi lên"); }
  const file = form.get(field);
  if (!(file instanceof File)) throw invalid("Chưa chọn tệp");
  if (file.size > max) throw invalid(`File tối đa ${maxMB} MB`);
  const fields: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (k !== field && typeof v === "string") fields[k] = v.slice(0, 1000);
  return { file, fields };
}
