/**
 * 轻量 MCP Client（HTTP JSON-RPC 2.0 / Streamable HTTP）
 *
 * 通过环境变量 MCP_EXTERNAL_SERVERS 配置外部 MCP 服务：
 * [{"name":"docs","url":"https://example.com/mcp","apiKey":"可选"}]
 *
 * - 自动 initialize + tools/list 发现外部工具，并带 5 分钟缓存；
 * - tools/call 供 Agent Function Calling 调用外部工具与数据源；
 * - 使用安全 fetch 进行 SSRF 校验，支持 JSON 与 SSE 两种响应格式。
 */
import {
  allowPrivateProviderUrls,
  createGuardedFetch,
  validateBaseUrlSyntax,
} from "@/lib/security/url-safety";

export interface ExternalMcpServerConfig {
  name: string;
  url: string;
  apiKey?: string;
  timeoutMs: number;
}

export interface ExternalMcpTool {
  server: string;
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_TOOLS = 16;
let toolCache: { expiresAt: number; tools: ExternalMcpTool[] } | null = null;
const sessions = new Map<string, string>();

/** 解析环境变量中的外部 MCP 服务配置，非法地址直接忽略 */
export function parseExternalMcpServers(
  raw: string | undefined = process.env.MCP_EXTERNAL_SERVERS
): ExternalMcpServerConfig[] {
  if (!raw?.trim()) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    const list = Array.isArray(parsed) ? parsed : [];
    const servers: ExternalMcpServerConfig[] = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const name = typeof record.name === "string" ? record.name.trim().slice(0, 40) : "";
      const url = typeof record.url === "string" ? record.url.trim() : "";
      if (!name || !url) continue;
      const checked = validateBaseUrlSyntax(url, {
        allowPrivate: allowPrivateProviderUrls(),
      });
      if (!checked.ok) continue;
      const timeoutMs =
        typeof record.timeoutMs === "number"
          ? Math.min(Math.max(Math.round(record.timeoutMs), 1000), 20000)
          : 8000;
      servers.push({
        name,
        url: checked.url.toString(),
        apiKey: typeof record.apiKey === "string" ? record.apiKey : undefined,
        timeoutMs,
      });
      if (servers.length >= 6) break;
    }
    return servers;
  } catch {
    return [];
  }
}

function parseMcpResponseBody(text: string, contentType: string): unknown | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (contentType.includes("text/event-stream") || trimmed.includes("data:")) {
    for (const line of trimmed.split(/\r?\n/)) {
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (!payload) continue;
      try {
        return JSON.parse(payload) as unknown;
      } catch {
        // 尝试下一条 data 行
      }
    }
  }
  try {
    return JSON.parse(trimmed) as unknown;
  } catch {
    return null;
  }
}

async function requestMcp(
  server: ExternalMcpServerConfig,
  method: string,
  params: Record<string, unknown>,
  id: number
): Promise<unknown> {
  const guardedFetch = createGuardedFetch({
    allowPrivate: allowPrivateProviderUrls(),
  });
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  };
  if (server.apiKey) headers.Authorization = `Bearer ${server.apiKey}`;
  const sessionId = sessions.get(server.url);
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;

  const response = await guardedFetch(server.url, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(server.timeoutMs),
  });
  const nextSession = response.headers.get("mcp-session-id");
  if (nextSession) sessions.set(server.url, nextSession);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = parseMcpResponseBody(
    await response.text(),
    response.headers.get("content-type") ?? ""
  ) as { result?: unknown; error?: { message?: string } } | null;
  if (!payload) throw new Error("MCP 服务返回空响应");
  if (payload.error) throw new Error(payload.error.message || "MCP 调用失败");
  return payload.result;
}

async function ensureInitialized(server: ExternalMcpServerConfig) {
  if (sessions.get(server.url)) return;
  await requestMcp(
    server,
    "initialize",
    {
      protocolVersion: "2024-11-05",
      capabilities: {},
      clientInfo: { name: "creative-prototype-assistant", version: "1.0.0" },
    },
    1
  );
}

/** 发现外部 MCP 服务提供的工具（带缓存，连接失败自动跳过） */
export async function listExternalMcpTools(
  options: { force?: boolean } = {}
): Promise<ExternalMcpTool[]> {
  const servers = parseExternalMcpServers();
  if (!servers.length) return [];
  if (!options.force && toolCache && toolCache.expiresAt > Date.now()) {
    return toolCache.tools;
  }

  const tools: ExternalMcpTool[] = [];
  for (const server of servers) {
    try {
      await ensureInitialized(server);
      const result = (await requestMcp(server, "tools/list", {}, 2)) as
        | { tools?: unknown[] }
        | null;
      const list = Array.isArray(result?.tools) ? result.tools : [];
      for (const raw of list) {
        if (!raw || typeof raw !== "object") continue;
        const record = raw as Record<string, unknown>;
        const name = typeof record.name === "string" ? record.name.trim() : "";
        if (!name) continue;
        tools.push({
          server: server.name,
          name,
          description:
            typeof record.description === "string" ? record.description : "",
          inputSchema:
            record.inputSchema && typeof record.inputSchema === "object"
              ? (record.inputSchema as Record<string, unknown>)
              : { type: "object", properties: {} },
        });
        if (tools.length >= MAX_TOOLS) break;
      }
    } catch (error) {
      console.warn(`[mcp-client] 无法连接外部 MCP 服务 ${server.name}:`, error);
    }
  }

  toolCache = { expiresAt: Date.now() + CACHE_TTL_MS, tools };
  return tools;
}

/** 调用外部 MCP 工具并提取文本结果 */
export async function callExternalMcpTool(
  serverName: string,
  toolName: string,
  args: Record<string, unknown>
): Promise<string> {
  const server = parseExternalMcpServers().find(
    (item) => item.name === serverName
  );
  if (!server) throw new Error(`外部 MCP 服务不存在：${serverName}`);
  await ensureInitialized(server);
  const result = (await requestMcp(
    server,
    "tools/call",
    { name: toolName, arguments: args },
    3
  )) as { content?: { type?: string; text?: string }[]; isError?: boolean } | null;
  if (result?.isError) {
    throw new Error("外部 MCP 工具执行失败");
  }
  const texts = Array.isArray(result?.content)
    ? result.content
        .filter((item) => item?.type === "text" && typeof item.text === "string")
        .map((item) => item.text as string)
    : [];
  return texts.join("\n").slice(0, 4000) || JSON.stringify(result ?? "").slice(0, 2000);
}

/** 供测试或配置变更后清空缓存 */
export function resetExternalMcpClientCache() {
  toolCache = null;
  sessions.clear();
}
