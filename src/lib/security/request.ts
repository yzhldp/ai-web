/**
 * 请求体安全读取
 * 在解析 JSON 前限制请求体大小，避免超大请求体耗尽内存（并缓解 Zod 集合校验 DoS）。
 */

export type JsonBodyResult =
  | { ok: true; data: unknown }
  | { ok: false; status: number; error: string };

/**
 * multipart 上传体积前置校验
 *
 * `request.formData()` 会先把整个请求体读入内存，超大请求可能耗尽内存。
 * 这里在解析前按 Content-Length 提前拒绝；multipart 边界与字段名会带来少量额外开销，
 * 因此预留 64KB 余量，文件本身的精确大小仍由后续校验处理。
 */
export function rejectOversizedMultipart(
  request: Request,
  maxBytes: number
): { ok: false; status: number; error: string } | null {
  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(contentLength) && contentLength > maxBytes + 64 * 1024) {
    return { ok: false, status: 413, error: "上传内容过大，请压缩后重试" };
  }
  return null;
}

export async function readJsonBody(
  request: Request,
  maxBytes = 256 * 1024
): Promise<JsonBodyResult> {
  const contentLength = Number(request.headers.get("content-length") ?? "");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, status: 413, error: "请求体过大" };
  }
  if (!request.body) {
    return { ok: false, status: 400, error: "请求体不是合法的 JSON" };
  }

  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => undefined);
          return { ok: false, status: 413, error: "请求体过大" };
        }
        text += decoder.decode(value, { stream: true });
      }
    }
    text += decoder.decode();
  } catch {
    return { ok: false, status: 400, error: "请求体读取失败" };
  }

  if (!text.trim()) {
    return { ok: false, status: 400, error: "请求体不能为空" };
  }
  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, status: 400, error: "请求体不是合法的 JSON" };
  }
}
