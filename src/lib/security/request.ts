/**
 * 请求体安全读取
 * 在解析 JSON 前限制请求体大小，避免超大请求体耗尽内存（并缓解 Zod 集合校验 DoS）。
 */

export type JsonBodyResult =
  | { ok: true; data: unknown }
  | { ok: false; status: number; error: string };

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
