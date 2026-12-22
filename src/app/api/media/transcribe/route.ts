import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import { allowPrivateProviderUrls, createGuardedFetch } from "@/lib/security/url-safety";
import { parseTranscriptionResponse } from "@/lib/multimodal/media";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_AUDIO_BYTES = 8 * 1024 * 1024;

interface TranscribeBody {
  dataUrl?: unknown;
  fileName?: unknown;
  mimeType?: unknown;
}

/**
 * POST /api/media/transcribe —— 可选音频转写服务
 *
 * 通过环境变量配置 OpenAI 兼容的 /audio/transcriptions 接口：
 *   AUDIO_TRANSCRIBE_API_KEY（必填，未配置时返回 503 与降级提示）
 *   AUDIO_TRANSCRIBE_BASE_URL（默认 https://api.openai.com/v1）
 *   AUDIO_TRANSCRIBE_MODEL（默认 whisper-1）
 *   AUDIO_TRANSCRIBE_LANGUAGE（可选，默认 zh）
 *
 * 未配置或调用失败时前端会降级提示用户手动填写转写文本，不影响其他功能。
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "未登录" }, { status: 401 });
  }

  const limited = rateLimit(`media:transcribe:${user.id}`, 6, 60 * 1000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "语音转写过于频繁，请稍后再试" },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfter) },
      }
    );
  }

  const apiKey = process.env.AUDIO_TRANSCRIBE_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        configured: false,
        error:
          "未配置语音转写服务，请在 .env 设置 AUDIO_TRANSCRIBE_API_KEY，或手动填写音频转写文本",
      },
      { status: 503 }
    );
  }

  const body = await readJsonBody(request, 12 * 1024 * 1024);
  if (!body.ok) {
    return NextResponse.json({ error: body.error }, { status: body.status });
  }
  const data = body.data as TranscribeBody;
  const dataUrl = typeof data?.dataUrl === "string" ? data.dataUrl : "";
  const match = dataUrl.match(/^data:(audio\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/);
  if (!match) {
    return NextResponse.json(
      { error: "音频数据格式不正确，仅支持 audio/* 的 base64 Data URL" },
      { status: 400 }
    );
  }
  const mimeType = match[1];
  let buffer: Buffer;
  try {
    buffer = Buffer.from(match[2], "base64");
  } catch {
    return NextResponse.json({ error: "音频解码失败" }, { status: 400 });
  }
  if (!buffer.length) {
    return NextResponse.json({ error: "音频内容为空" }, { status: 400 });
  }
  if (buffer.length > MAX_AUDIO_BYTES) {
    return NextResponse.json({ error: "音频文件不能超过 8MB" }, { status: 413 });
  }

  const fileName =
    typeof data.fileName === "string" && data.fileName.trim()
      ? data.fileName.trim().slice(0, 160)
      : "audio.webm";
  const baseUrl = (
    process.env.AUDIO_TRANSCRIBE_BASE_URL?.trim() || "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = process.env.AUDIO_TRANSCRIBE_MODEL?.trim() || "whisper-1";
  const language = process.env.AUDIO_TRANSCRIBE_LANGUAGE?.trim() || "zh";

  try {
    const guardedFetch = createGuardedFetch({
      allowPrivate: allowPrivateProviderUrls(),
    });
    const form = new FormData();
    form.append(
      "file",
      new Blob([new Uint8Array(buffer)], { type: mimeType }),
      fileName
    );
    form.append("model", model);
    if (language) form.append("language", language);
    form.append("response_format", "json");

    const response = await guardedFetch(`${baseUrl}/audio/transcriptions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) {
      console.warn(`[media] 语音转写服务返回 ${response.status}`);
      return NextResponse.json(
        { configured: true, error: "语音转写服务暂时不可用，请手动填写转写文本" },
        { status: 502 }
      );
    }
    const payload = await response.json().catch(() => null);
    const text = parseTranscriptionResponse(payload);
    if (!text) {
      return NextResponse.json(
        { configured: true, error: "语音转写结果为空，请手动填写转写文本" },
        { status: 502 }
      );
    }
    return NextResponse.json({ configured: true, text, model });
  } catch (error) {
    console.warn("[media] 语音转写失败:", error);
    return NextResponse.json(
      { configured: true, error: "语音转写失败，请手动填写转写文本" },
      { status: 502 }
    );
  }
}
