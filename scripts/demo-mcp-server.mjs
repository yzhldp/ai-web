/**
 * 外部 MCP 演示服务（HTTP JSON-RPC 2.0 / Streamable HTTP）
 *
 * 用途：用于演示本项目 MCP Client 接入外部工具与数据源的能力：
 *   1. 启动：pnpm mcp:demo（默认监听 http://127.0.0.1:8787/mcp）
 *   2. 在 .env 中配置：
 *      ALLOW_PRIVATE_PROVIDER_URLS="true"
 *      MCP_EXTERNAL_SERVERS='[{"name":"demo-cases","url":"http://127.0.0.1:8787/mcp"}]'
 *   3. 重启应用后，Agent 的 Function Calling 会自动发现并可按需调用外部工具。
 *
 * 工具：
 *   - lookup_public_case：按关键词检索公开创新项目案例资料（本地演示数据）
 *   - get_evaluation_rubric：返回项目评审维度与检查清单
 *
 * 零外部依赖，仅使用 Node.js 内置模块，方便评委本地复现。
 */
import http from "node:http";

const PORT = Number(process.env.MCP_DEMO_PORT || 8787);
const HOST = process.env.MCP_DEMO_HOST || "127.0.0.1";
const PROTOCOL_VERSION = "2024-11-05";
const SERVER_INFO = { name: "ai-web-demo-mcp", version: "1.0.0" };

/** 公开案例资料（仅用于演示外部数据源接入，不代表任何真实经营数据） */
const PUBLIC_CASES = [
  {
    id: "campus-secondhand-books",
    title: "校园二手教材交易平台",
    tags: ["校园", "二手", "交易", "教材"],
    summary:
      "面向高校学生的闲置教材流转场景，常见做法是实名认证、按课程/教材版本分类、担保或线下自提，并通过毕业季与开学季运营降低获客成本。",
    reference: "公开高校二手交易产品形态整理",
  },
  {
    id: "lab-equipment-booking",
    title: "实验室设备预约与巡检系统",
    tags: ["校园", "预约", "设备", "巡检", "审批"],
    summary:
      "解决实验室设备种类多、人工登记易冲突的问题，通常包含时段预约、审批流、使用记录与二维码巡检，可作为执行工作区任务拆解的参考案例。",
    reference: "公开校园信息化案例整理",
  },
  {
    id: "community-kitchen",
    title: "社区共享厨房预约平台",
    tags: ["社区", "预约", "共享", "本地生活"],
    summary:
      "社区共享厨房通常围绕时段预约、卫生安全、食材成本与社区运营展开，适合用来演示需求分析、成本测算与风险清单工具。",
    reference: "公开社区服务案例整理",
  },
  {
    id: "campus-event-signup",
    title: "校园活动报名与名单管理工具",
    tags: ["校园", "活动", "报名", "社团", "名单"],
    summary:
      "社团活动报名常见痛点是群接龙统计混乱、名额难控与通知重复，产品通常提供在线报名、名额限制、名单导出与提醒。",
    reference: "公开学生社团工具案例整理",
  },
  {
    id: "culture-tourism-guide",
    title: "文旅景区智能导览助手",
    tags: ["文旅", "导览", "景区", "票务", "内容"],
    summary:
      "景区导览类产品通常结合定位、语音讲解、路线推荐与票务预约，并需考虑节假日高并发与内容版权合规。",
    reference: "公开文旅数字化案例整理",
  },
  {
    id: "agriculture-traceability",
    title: "农业种植溯源与合作社管理",
    tags: ["农业", "溯源", "物联网", "合作社"],
    summary:
      "农业数字化项目常见模块包括种植记录、物联网采集、溯源二维码与合作社结算，落地时需考虑农村网络条件与用户使用门槛。",
    reference: "公开农业数字化案例整理",
  },
];

const TOOLS = [
  {
    name: "lookup_public_case",
    description:
      "按关键词检索公开创新项目案例资料（校园、文旅、社区、农业等场景），返回案例摘要与参考来源说明，用于方案生成时补充公开案例参考。",
    inputSchema: {
      type: "object",
      properties: {
        keyword: {
          type: "string",
          description: "检索关键词，例如：校园 二手 教材",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 5,
          description: "返回条数，默认 3",
        },
      },
      required: ["keyword"],
      additionalProperties: false,
    },
  },
  {
    name: "get_evaluation_rubric",
    description:
      "返回项目方案的评审维度与检查清单（技术深度、创新性、前端工程、实用性、用户体验、社会价值与商业潜力），用于自查或补充验收标准。",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
];

function runTool(name, args) {
  if (name === "lookup_public_case") {
    const keyword = typeof args?.keyword === "string" ? args.keyword.trim() : "";
    if (!keyword) throw new Error("keyword 不能为空");
    const terms = keyword.toLowerCase().split(/\s+/).filter(Boolean);
    const limit = Math.min(Math.max(Number(args?.limit) || 3, 1), 5);
    const matched = PUBLIC_CASES.map((item) => {
      const haystack = `${item.title} ${item.tags.join(" ")} ${item.summary}`.toLowerCase();
      const score = terms.reduce((sum, term) => sum + (haystack.includes(term) ? 1 : 0), 0);
      return { item, score };
    })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.item);
    const results = matched.length ? matched : PUBLIC_CASES.slice(0, limit);
    return JSON.stringify(
      {
        query: keyword,
        note: "公开案例资料仅用于演示外部 MCP 数据源接入，不包含真实经营或用户数据。",
        results: results.map((item) => ({
          title: item.title,
          summary: item.summary,
          tags: item.tags,
          reference: item.reference,
        })),
      },
      null,
      2
    );
  }
  if (name === "get_evaluation_rubric") {
    return JSON.stringify(
      {
        dimensions: [
          { name: "AI 技术深度", weight: "35%", focus: "大模型集成 / Agent 工作流 / RAG / 多模态 / AI 安全 / MCP 与工具集成" },
          { name: "创新性", weight: "25%", focus: "选题创新 / 技术创新 / 交互模式创新" },
          { name: "前端工程质量", weight: "10%", focus: "代码质量 / 组件化架构 / 性能优化" },
          { name: "实用性", weight: "10%", focus: "场景真实性 / 解决方案有效性" },
          { name: "用户体验", weight: "10%", focus: "UI 视觉 / 交互体验 / AI 交互体验" },
          { name: "社会价值与商业潜力", weight: "10%", focus: "社会价值 / 商业模式与市场空间" },
        ],
        checklist: [
          "是否有可复现的评测数据与基线对比",
          "AI 输出是否有依据、可追溯、可降级",
          "核心流程是否形成闭环并可完整演示",
          "工程化是否有测试、构建、性能预算与部署方案",
          "是否说明数据边界，不使用虚构试点数据",
        ],
      },
      null,
      2
    );
  }
  throw new Error(`未知工具：${name}`);
}

function handleRpc(payload) {
  if (!payload || payload.jsonrpc !== "2.0" || typeof payload.method !== "string") {
    return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } };
  }
  const { id, method, params } = payload;
  if (id === undefined && method.startsWith("notifications/")) return null;

  switch (method) {
    case "initialize":
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER_INFO,
        },
      };
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      const name = params?.name;
      if (typeof name !== "string" || !TOOLS.some((tool) => tool.name === name)) {
        return { jsonrpc: "2.0", id, error: { code: -32602, message: `未知工具：${String(name)}` } };
      }
      try {
        const text = runTool(name, params?.arguments ?? {});
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text }], isError: false },
        };
      } catch (error) {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: error instanceof Error ? error.message : "工具执行失败" },
        };
      }
    }
    default:
      return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}

const server = http.createServer((req, res) => {
  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify(
        {
          ...SERVER_INFO,
          protocolVersion: PROTOCOL_VERSION,
          transport: "http-json-rpc",
          endpoint: `http://${HOST}:${PORT}/mcp`,
          tools: TOOLS.map(({ name, description }) => ({ name, description })),
        },
        null,
        2
      )
    );
    return;
  }
  if (req.method !== "POST") {
    res.writeHead(405).end();
    return;
  }
  let body = "";
  req.on("data", (chunk) => {
    body += chunk;
    if (body.length > 64 * 1024) req.destroy();
  });
  req.on("end", () => {
    let payload;
    try {
      payload = JSON.parse(body || "{}");
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }));
      return;
    }
    const response = handleRpc(payload);
    if (response === null) {
      res.writeHead(204).end();
      return;
    }
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify(response));
  });
});

server.listen(PORT, HOST, () => {
  console.log(`[demo-mcp] 已启动：http://${HOST}:${PORT}/mcp`);
  console.log("[demo-mcp] 在 .env 配置 ALLOW_PRIVATE_PROVIDER_URLS=true 与 MCP_EXTERNAL_SERVERS 后重启应用即可接入");
});
