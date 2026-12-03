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
