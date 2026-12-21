import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  callExternalMcpTool,
  listExternalMcpTools,
  parseExternalMcpServers,
  resetExternalMcpClientCache,
} from "@/lib/mcp/client";

let server: http.Server;
let baseUrl = "";

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
    });
    req.on("end", () => {
      const payload = JSON.parse(body || "{}") as {
        id?: number;
        method?: string;
        params?: { name?: string; arguments?: Record<string, unknown> };
      };
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Mcp-Session-Id", "test-session");
      if (payload.method === "initialize") {
        res.end(JSON.stringify({ jsonrpc: "2.0", id: payload.id, result: {} }));
      } else if (payload.method === "tools/list") {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              tools: [
                {
                  name: "lookup_market",
                  description: "查询市场公开信息",
                  inputSchema: {
                    type: "object",
                    properties: { keyword: { type: "string" } },
                    required: ["keyword"],
                  },
                },
              ],
            },
          })
        );
      } else if (payload.method === "tools/call") {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            result: {
              content: [
                {
                  type: "text",
                  text: `外部结果：${payload.params?.name} ${JSON.stringify(payload.params?.arguments)}`,
                },
              ],
              isError: false,
            },
          })
        );
      } else {
        res.end(
          JSON.stringify({
            jsonrpc: "2.0",
            id: payload.id,
            error: { code: -32601, message: "Method not found" },
          })
        );
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}/mcp`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  delete process.env.MCP_EXTERNAL_SERVERS;
  delete process.env.ALLOW_PRIVATE_PROVIDER_URLS;
});

describe("MCP Client 外部工具集成", () => {
  it("解析外部 MCP 配置并过滤非法地址", () => {
    const servers = parseExternalMcpServers(
      JSON.stringify([
        { name: "docs", url: "https://example.com/mcp", apiKey: "secret" },
        { name: "bad", url: "javascript:alert(1)" },
        { name: "", url: "https://example.com/mcp" },
      ])
    );
    expect(servers).toHaveLength(1);
    expect(servers[0]).toMatchObject({
      name: "docs",
      url: "https://example.com/mcp",
      apiKey: "secret",
    });
  });

  it("自动 initialize、发现工具并调用外部 MCP 工具", async () => {
    process.env.ALLOW_PRIVATE_PROVIDER_URLS = "true";
    process.env.MCP_EXTERNAL_SERVERS = JSON.stringify([
      { name: "market", url: baseUrl, timeoutMs: 3000 },
    ]);
    resetExternalMcpClientCache();

    const tools = await listExternalMcpTools({ force: true });
    expect(tools).toHaveLength(1);
    expect(tools[0]).toMatchObject({
      server: "market",
      name: "lookup_market",
      description: "查询市场公开信息",
    });
    expect(tools[0].inputSchema).toMatchObject({ type: "object" });

    const output = await callExternalMcpTool("market", "lookup_market", {
      keyword: "校园二手教材",
    });
    expect(output).toContain("外部结果");
    expect(output).toContain("校园二手教材");
  });
});
