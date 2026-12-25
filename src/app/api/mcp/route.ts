import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getClientIp, rateLimit } from "@/lib/rate-limit";
import { readJsonBody } from "@/lib/security/request";
import {
  MCP_PROTOCOL_VERSION,
  MCP_SERVER_INFO,
  handleMcpRequest,
  listMcpTools,
} from "@/lib/mcp/server";
import { parseExternalMcpServers } from "@/lib/mcp/client";

/** 校验请求携带的 MCP API Key（仅在配置了 MCP_API_KEY 时使用） */
function hasValidMcpKey(request: Request, configuredKey: string): boolean {
  const auth = request.headers.get("authorization");
  const headerKey = request.headers.get("x-mcp-key");
  const provided = auth?.startsWith("Bearer ")
    ? auth.slice("Bearer ".length)
    : headerKey;
  const expectedBuffer = Buffer.from(configuredKey);
  const providedBuffer = Buffer.from(provided ?? "");
  return (
    expectedBuffer.length === providedBuffer.length &&
    timingSafeEqual(expectedBuffer, providedBuffer)
  );
}

/**
 * GET /api/mcp —— MCP 服务描述与工具清单
 * 工具清单与协议信息无需登录即可发现；
 * 外部 MCP 服务地址属于内部配置，仅对已登录用户或持有正确 MCP Key 的客户端展示。
 */
export async function GET(request: Request) {
  const limited = rateLimit(`mcp:get:${getClientIp(request)}`, 60, 60_000);
  if (!limited.ok) {
    return NextResponse.json(
      { error: "请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limited.retryAfter) } }
    );
  }

  const configuredKey = process.env.MCP_API_KEY;
  const keyMatched = configuredKey ? hasValidMcpKey(request, configuredKey) : false;
  const canSeeExternalServers =
    keyMatched || Boolean(await getCurrentUser().catch(() => null));

  return NextResponse.json(
    {
      ...MCP_SERVER_INFO,
      protocolVersion: MCP_PROTOCOL_VERSION,
      transport: "http-json-rpc",
      endpoint: "/api/mcp",
      tools: listMcpTools(),
      ...(canSeeExternalServers
        ? {
            externalServers: parseExternalMcpServers().map((server) => ({
              name: server.name,
              url: server.url,
            })),
          }
        : {}),
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * POST /api/mcp —— MCP JSON-RPC 2.0 请求入口
 *
 * 鉴权：配置 MCP_API_KEY 时使用 Bearer / x-mcp-key；
 * 未配置时回退到登录会话，方便站内与评审直接调用。
 */
export async function POST(request: Request) {
  const configuredKey = process.env.MCP_API_KEY;
  let identity: string;

  if (configuredKey) {
    if (!hasValidMcpKey(request, configuredKey)) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32001, message: "MCP 鉴权失败" },
        },
        { status: 401 }
      );
    }
    identity = "api-key";
  } else {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        {
          jsonrpc: "2.0",
          id: null,
          error: { code: -32001, message: "未登录且未配置 MCP_API_KEY" },
        },
        { status: 401 }
      );
    }
    identity = user.id;
  }

  const limited = rateLimit(
    `mcp:minute:${identity}:${getClientIp(request)}`,
    60,
    60_000
  );
  if (!limited.ok) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: -32000,
          message: `请求过于频繁，请 ${limited.retryAfter} 秒后重试`,
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(limited.retryAfter) },
      }
    );
  }

  const body = await readJsonBody(request, 64 * 1024);
  if (!body.ok) {
    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id: null,
        error: {
          code: body.status === 413 ? -32600 : -32700,
          message: body.status === 413 ? "Request too large" : "Parse error",
        },
      },
      { status: body.status }
    );
  }

  const result = await handleMcpRequest(body.data);
  // 通知类消息（如 notifications/initialized）无需响应体
  if (result === null) {
    return new NextResponse(null, { status: 204 });
  }

  return NextResponse.json(result, {
    headers: { "Cache-Control": "no-store" },
  });
}
