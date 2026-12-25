# 创意雏形合成助手

> 输入零散的痛点、需求与奇思妙想，AI Agent 帮你聚合成完整、可执行、可追溯的项目雏形规划。

「创意雏形合成助手」是一款基于 **Next.js 15 App Router** 全栈开发的 AI Web 应用（传智杯 AI Web 参赛项目）。用户往往只有零散的痛点、需求与奇思妙想，却没有成型的项目；本产品通过 **多阶段 Agent 工作流 + RAG 检索增强 + 工具调用 + 多模态理解**，一键生成结构化、有依据、可质检的项目雏形规划。

- 仓库地址：<https://github.com/yzhldp/ai-web>
- 技术栈：Next.js 15 + TypeScript + Prisma + Vercel AI SDK + DeepSeek
- 部署方式：Docker Compose 一键启动

---

## ✨ 核心能力

### Agent 多阶段工作流（可观测）

```
需求解析 → 知识检索 → 工具推理 → 方案生成 → 质检与架构图
```

- 每个阶段通过 SSE 推送状态、耗时与中间结论，前端时间线实时展示；
- 支持「深度模式」（完整五阶段）与「快速模式」（单次生成）；
- 支持中途停止、失败降级，生成过程不再是黑盒。

### RAG 检索增强

- 内置 30 篇领域知识、98 个知识切块：技术选型、AI 工程、商业模式、MVP、排期、行业场景、合规与答辩要点；
- 中文二元组分词 + 同义词扩展 + 停用词过滤，**BM25 + 稀疏向量余弦混合检索 + 特征重排**；
- 生成内容标注 `[编号]` 来源，前端可查看每条依据的双通道得分，并校验引用是否能回查知识库原文；
- 内置 100 条标注评测集（单文档 40 / 多文档 20 / 同义改写 22 / 无答案 18），默认重排通道 Recall@6 96.7%、HitRate@6 100%、MRR 0.923、拒答准确率 100%；可一键查看 **Recall@3/6/10、HitRate、MRR、Precision@6、nDCG@6 与拒答准确率** 及四种检索通道消融；
- 无需外部向量数据库，Docker 单机即可运行。

### Function Calling 工具集成

- `search_knowledge_base`：知识库检索
- `recommend_tech_stack`：按场景 / 团队规模推荐技术栈
- `estimate_schedule`：按模块数与复杂度估算排期
- `risk_checklist`：生成技术 / 市场 / 合规风险清单
- `web_search`：通过 Tavily 联网获取最新政策、市场价格与竞品动态

工具参数由 Zod 约束；模型不支持工具调用时自动切换确定性规则引擎。

### MCP Server（可被外部 Agent 调用）

- 内置 `POST /api/mcp`，实现 MCP HTTP JSON-RPC 2.0 的 `initialize` / `tools/list` / `tools/call` / `ping`；
- 对外暴露知识检索、技术选型、排期估算、风险清单 4 个工具，附 JSON Schema，可直接被 MCP 客户端发现与调用；
- `GET /api/mcp` 提供服务发现信息；`MCP_API_KEY` 支持 Bearer / `x-mcp-key` 鉴权，未配置时回退登录会话；
- 与站内 Function Calling 复用同一套工具实现，避免两套逻辑漂移；
- 详见 [docs/10-MCP接入说明.md](docs/10-MCP接入说明.md)。

### 多供应商路由与自动故障转移

- 支持 DeepSeek / 通义千问 / 智谱 GLM / Kimi / 豆包 / 文心一言 / 腾讯混元 / 讯飞星火 / MiniMax / 阶跃星辰 / 零一万物 / 百川 / 商汤 / 硅基流动等国内主流平台，以及自定义 OpenAI 兼容服务与本地 Ollama；
- 工具创新 / 创业创新页在「创新合成」按钮下方提供模型选择器，可随时指定优先模型，选择会记住并在下次进入时恢复；
- 通过环境变量启用供应商，按优先级自动切换；非流式调用遇到超时、报错或非法 JSON 都会切换下一家；
- 流式生成在首 Token 之前失败可无缝切换，开始输出后不切换，避免内容重复；
- 工作台实时显示本次使用的供应商、模型与切换次数，并可展开查看**逐次调用链路**（成功 / 失败、耗时与错误摘要）；
- 设置 `AI_FAILOVER_DEMO=1` 可强制首选供应商返回 401，现场演示自动切换，无需准备第二家真实密钥；
- 个人主页可运行真实模型质量评测（结构化 JSON / Function Calling / 引用标记）。

### 自带 API Key（所有页面可配置）

- 每个页面左下角都有「API Key」入口，登录后可直接配置自己的模型密钥；
- 工具创新 / 创业创新页在「创新合成」按钮下方也内嵌同款可折叠面板，无需打开悬浮窗；
- 支持 DeepSeek、智谱 GLM、通义千问、Kimi、豆包等预设平台，也支持自定义 OpenAI 兼容 Base URL 与模型名；
- 面板支持 Key 明文/密文切换、启用开关、教程折叠、服务商速查与常见问题；
- Key 使用 **AES-256-GCM 加密**后入库，页面只显示后四位；接口不返回明文、不写日志；
- 支持「保存 / 测试连接 / 删除」；删除后自动回退服务器配置；
- 内置分步图文教程：从平台创建 Key、保存、测试到在生成页使用。

### 可视化资源库（参与 RAG 检索）

- 新增 `/resources` 页面，集中管理「我的资源」与「内置知识库」；
- 支持上传 **PDF / DOCX / TXT / Markdown / CSV / JSON / PNG / JPG / WEBP / GIF**，单文件不超过 8MB；
- 上传后自动抽取文本并切块，图片在配置视觉模型时自动提取 OCR 文字与内容理解并写入检索文本，未配置或识别失败时回退标题与描述；
- AI 生成方案时，用户资源与 30 篇内置知识同时召回，来源面板标注「我的资源」；
- 支持搜索、类型筛选、图片预览、原文件下载与删除。

### 方案执行工作区（任务打卡 + AI 成果检验 + 资料库）

- 首页功能轮播图第 3 张卡片提供「方案执行工作区」入口（并可通过吸顶「首页目录」快速定位），导航栏新增「方案执行」，方案详情页提供「去执行此方案」，统一进入 `/execution`；
- 选择任一已生成的方案创建执行工作区，AI 自动把方案拆解为 5-8 个可打卡任务（未配置模型或调用失败时按方案 Markdown 结构降级生成），支持手动添加与删除任务；
- 每个任务自动附带详细教程、3-5 条执行步骤及配套资料：AI 拆解时从内置资料目录中选择匹配资源，服务端再按关键词与内容检索合并匹配结果，并同步匹配工作区中用户上传的资料；未使用 AI 时本地规则同样补齐教程、步骤与资料；
- 工作区资料库内置 16 份资料，覆盖图片、PDF、文档与网页链接（含需求 PRD 模板、测试验收清单、任务执行检查表、MVP 验证工作纸、系统架构图、任务看板图、增长漏斗图、用户访谈提纲、上线检查清单、商业模式画布等），支持图片预览与直接打开；
- 用户可在工作区资料库上传 PDF / DOCX / TXT / Markdown / CSV / JSON / 图片（单文件不超过 8MB），上传后自动解析文本并可在「我的资料」中预览、打开或删除；也支持添加外部链接与学习笔记；
- 任务打卡提交执行说明与可选成果链接，优先调用站内多供应商模型检验成果，输出 0-100 分、通过结论、亮点与改进建议并留存打卡记录；AI 不可用时降级为本地规则校验并明确标识；
- 执行进度、已通过 / 待改进 / 待执行统计与资料数量实时同步，方案删除时关联工作区数据级联清理。

### 多模态能力（图片结构化理解 + 音视频素材 + 语音输入 + 图片 OCR）

- **图片结构化理解**：上传界面截图、手绘草图、白板照片或流程图，视觉模型输出结构化 JSON，经 Zod 校验规范为「图片类型 + 概述 + OCR 文字 + 界面 / 元素 + 流程 / 步骤 + 设计建议」；解析失败自动降级为纯文本概述；
- **结果可视化与持久化**：工作台与方案详情展示多模态理解卡片，可展开查看建议 Mermaid 流程图；结构化结果随方案保存到 `ProjectPlan.imageInsight`；
- **图片资源 OCR**：资源库 / 执行资料库上传图片时自动调用视觉模型 OCR，OCR 文字与理解结果写入切块参与 RAG 检索；未配置视觉模型或识别失败时回退标题与描述并给出提示；
- **音视频素材**：工作台支持上传音频 / 视频；视频在浏览器端从最多 6 个候选帧中按亮度/对比度/细节自动过滤黑屏、过曝、空白与低细节画面后选取最多 4 帧拼成故事板参考图，支持阶段进度与取消；音频可调用可选的 OpenAI 兼容 `/audio/transcriptions` 转写服务（`AUDIO_TRANSCRIBE_API_KEY`），未配置或失败时提示手动填写转写文本；转写文本作为需求素材先经过安全审查再进入 Agent；
- **语音输入**：方案工作台的痛点 / 需求 / 奇思妙想均支持浏览器 Web Speech API 语音输入，不支持时提示降级；
- **图表输出**：自动生成 Mermaid 架构图，支持导出 SVG；
- 未配置视觉模型 / 转写服务时自动降级并提示，不影响主流程。

### AI 安全与可控

- 提示词注入检测、违法违规内容拦截；
- 手机号 / 邮箱 / 身份证号脱敏；
- 输出内部标记清理、AI 生成声明、超长截断；
- 用户级分钟 / 日级限流；
- `AiAuditLog` 记录每次调用的耗时、Token、检索数、工具数与安全标记，个人主页可查；
- 安全加固：7 类提示词注入模式检测、CSP / HSTS / nosniff 等安全响应头、模型 Base URL 出站 SSRF 防护、资源上传魔数校验与安全 MIME 回放、上传请求体前置体积拦截、请求体大小限制、输入字段校验与限流内存保护、账号维度登录限流与等耗时校验、MCP 外部服务配置仅登录可见；健康检查仅暴露脱敏状态。

### 其他功能

- 双模式：🛠️ 工具创新（软件开发规划） / 💼 创业创新（商业项目规划）
- 方案迭代复用完整 Agent 工作流，支持从个人主页 / 方案详情载入历史方案继续迭代（可修改痛点、需求、想法或补充需求），迭代后自动保存并刷新知识依据、质检与架构图
- 方案详情支持导出 Markdown、打印 / 另存 PDF
- 方案自动保存、评论交流、历史方案管理
- **工作台体验优化**：首次进入展示「3 步快速开始」引导（可关闭并记住偏好）、支持 `Ctrl/⌘ + Enter` 快捷生成、音视频素材面板与可编辑转写文本
- **公开 / 私有项目**：个人主页可一键切换项目可见性；公开项目展示在个人公开主页与首页「社区精选」，并允许其他登录用户浏览与评论
- **社区化评论区**：支持评论、楼中楼回复、点赞、收藏；个人主页新增「点赞」「收藏」标签，集中查看互动过的评论
- 全局可拖拽卡通悬浮助手「点子」：在根布局统一挂载，所有页面均可使用；支持位置记忆、本地 FAQ 与统一路由目录（首页 / 工具创新 / 创业创新 / 方案执行 / 资源库 / 评测中心 / 课程导师 / 个人主页）；AI 回答携带最近对话与当前页面上下文，服务端与客户端双重校验 `[[NAV:id]]` 标记（兼容路径与中文名称），歧义指令主动澄清；明确且无歧义的导航指令由服务端直接返回结构化跳转（`fastPath`，不调用模型），历史上下文仅保留最近 4 条、每条截断 300 字，输出限制 320 tokens；支持上传/粘贴图片调用视觉模型识别（OCR、界面元素、流程、设计建议）并在文本模型失败时返回图片摘要，图片上传前压缩至最长边 896px、质量 0.72；页面任意文字选中后弹出「要问一下点子吗？」确认气泡，确认后将选中内容填入对话框再由用户补充或发送；未接入 AI 也可用
- **方案执行工作区**：首页功能轮播图第 3 张卡片提供入口，按已生成方案拆解任务、逐项打卡并由 AI 检验成果，工作区资料库沉淀学习资料与常用资源
- 账号体系：注册 / 登录 / 退出，JWT + HttpOnly Cookie；私有方案与评论仅作者可见，公开方案开放社区交流
- **个人资料**：个人主页可修改昵称、本地上传图片更换头像（JPG / PNG / WEBP / GIF，上传前支持拖动裁剪、缩放与旋转调整后再确认，可移除恢复默认），头像同步展示在导航栏、评论区、公开主页与方案作者处
- **明暗主题与中英文切换**：导航栏与登录页均可一键切换浅色 / 深色主题与中文 / 英文界面，偏好持久化到本地，服务端页面与提示文案同步切换
- **科技感视觉与首页轮播**：首页新增可点击轮播图（工具创新 / 创业创新 / 方案执行 / 资源库 / 个人主页 / 悬浮助手点子，支持自动播放、圆点与方向键切换，点击点子卡片可直接唤起对话面板），并提供吸顶「首页目录」快速定位功能亮点、核心能力、三步流程、今日灵感、适用场景与社区精选；配合极光网格背景、玻璃拟态卡片、鼠标聚光、能力关键词跑马灯、渐变标题与动效；登录页、导航栏与工作台页面同步升级
- **内容可信度与可追溯**：综合五维质检、引用覆盖、原文回查与无效引用校验计算 0-100 可信度，在方案详情、工作台结果、个人主页与社区卡片展示；正文 `[n]` 引用可点击定位来源并提示无效引用；提供分享链接复制与 AI 生成声明
- **今日灵感模板与社区动态**：首页提供 6 个可一键套用的灵感模板（自动填入对应工作台），并展示社区实时方案 / 公开项目 / 评论 / 创作者数据，降低使用门槛并增强持续使用动力
- **Agent 自主决策与 MCP 双向集成**：生成前自动评估输入复杂度、迭代/多模态上下文与实时信息需求，自主选择检索范围、工具组合与是否启用联网搜索；检索召回不足时自动扩展关键词二次检索；内置 MCP Server 同时支持通过 `MCP_EXTERNAL_SERVERS` 接入外部 MCP 工具参与 Function Calling；提供零依赖外部 MCP 演示服务（`pnpm mcp:demo`，暴露公开案例查询与评审清单工具），便于一键本地联调
- **Critic 自评审与自动修订**：深度模式下由 Critic 对照五维质检找出薄弱项并产出修订稿，重新执行安全清理、引用校验与质检复评；分数未提升时自动保留初稿，界面展示初稿 → 修订稿评分、Critic 评审意见、修订章节与行级 Diff
- **评测中心与公开基准**：`/evaluation` 页面集中展示 100 条标注集 RAG 检索评测与四通道消融（混合+重排 96.7% vs 混合 94.3% vs BM25 91.9% vs 向量 81.1% Recall@6）、Agent 初稿 vs Critic 自修订 A/B 对比、模型能力评测，以及安全 40 条 / 多模态 11 条 / 音视频素材 17 条 / Agent 决策 10 场景 46 断言 / Critic 自修订 9 场景 35 断言离线基准（零外部调用，可随时复跑），支持一键导出 Markdown 评测报告；首屏仅请求知识库统计与 RAG 评测（由 5 个并发请求降为 2 个），其余标签切换时懒加载，RAG 评测结果服务端缓存 10 分钟并支持 `?force=1` 强制刷新；每次深度生成轨迹持久化到 `AgentRun`，测量方法与数据边界见 [docs/16-公开基准与评测报告.md](docs/16-公开基准与评测报告.md)
- **课程与导师空间**：新增 `/courses` 页面，教师建课生成 6 位邀请码，学生凭邀请码加入；自动汇总成员方案、执行任务完成率、AI 检验均分与通过率；教师可查看成员方案详情、生成 AI 导师简报（模型不可用时自动降级本地规则）并一键导出过程评估 Markdown 报告，详见 [docs/14-试点方案与效果评估.md](docs/14-试点方案与效果评估.md)
- **前端重构、成本与性能优化**：拆分执行任务卡、方案输入面板、课程成员面板与离线基准面板，Markdown 渲染按需加载，评测中心按标签懒加载；`ProjectPlan` 新增 `(visibility, updatedAt)` 与 `(userId, updatedAt)` 索引（迁移 `20261224000000_perf_indexes`）；助手明确导航零 Token 直返、输出 `maxTokens` 限制与图片压缩、视觉解析输出限制 700 tokens；最新构建 13 个页面路由全部通过性能预算，中位 gzip 213KB、最大 256.4KB，`pnpm perf:budget` 接入 CI，详见 [docs/15-性能与前端重构报告.md](docs/15-性能与前端重构报告.md)
- **适用场景与商业模式**：首页展示高校创新教育、创业孵化器、企业创新立项三类场景与个人免费版 / 个人进阶版 / 机构高校版商业模式，详见 [docs/13-商业模式与创新说明.md](docs/13-商业模式与创新说明.md)

---

## 🏗️ 技术架构

```mermaid
flowchart TD
  U[浏览器 / 移动端] --> N[Next.js 15 App Router]
  N --> A[Agent 编排器<br/>需求解析 → 检索 → 工具 → 生成 → 质检]
  A --> R[RAG 混合检索<br/>BM25 + 稀疏向量]
  R --> K[(内置 30 篇知识库)]
  A --> T[Function Calling 工具集]
  A --> G[多供应商网关<br/>失败自动切换]
  G --> P[DeepSeek / 通义 / 智谱 / Kimi ...]
  A --> D[(Prisma + SQLite)]
  N --> M[MCP Server<br/>JSON-RPC 2.0]
  A --> E[SSE 事件流]
  E --> U
```

| 层级 | 技术选型 |
| --- | --- |
| 核心框架 | Next.js 15（App Router）+ TypeScript（strict） |
| 样式方案 | Tailwind CSS |
| UI 组件 | shadcn/ui + lucide-react |
| 动画交互 | Framer Motion |
| 数据库 | SQLite（单文件，零额外服务） |
| ORM | Prisma |
| 用户认证 | bcryptjs + jose JWT + HttpOnly Cookie |
| AI 能力 | Vercel AI SDK + 国内主流多供应商（DeepSeek / 通义千问 / 智谱 GLM / Kimi / 豆包 / 文心一言 / 混元 / 星火 / MiniMax / 阶跃 / 零一万物 / 百川 / 商汤 / 硅基流动），自动故障转移 |
| 结构化输出 | JSON 提示词 + Zod Schema 校验 |
| 检索 | 自研 BM25 + 稀疏向量混合检索 |
| 图表 | Mermaid（按需动态加载） |
| 校验 | Zod |
| 部署 | Docker + Docker Compose |

AI 技术细节见 [docs/04-AI技术方案.md](docs/04-AI技术方案.md)。

### 依赖清单

| 类别 | 主要依赖 | 版本 |
| --- | --- | --- |
| 运行时 | Node.js | >= 20（已验证 20 / 22 / 24 / 26） |
| 包管理器 | pnpm | 10.x（随 `pnpm-lock.yaml` 锁定） |
| 框架 | next / react / react-dom | 15.5.x / 18.3.x |
| 语言 | typescript | 5.x |
| 数据库 | @prisma/client / prisma | 5.22.x |
| AI | ai / @ai-sdk/openai | 4.1.x / 1.1.x |
| 结构化校验 | zod | 3.25.x |
| 检索与图表 | mermaid | 12.x |
| 样式与组件 | tailwindcss / shadcn-ui / lucide-react | 3.4.x / — / 0.454.x |
| 认证与安全 | bcryptjs / jose | 2.4.x / 5.9.x |
| 动画 | framer-motion | 11.x |

完整依赖与精确版本见 `package.json` 与 `pnpm-lock.yaml`。

---

## 📦 本地运行

### 环境要求

- Node.js >= 20（已验证 20 / 22 / 24 / 26，推荐 20 LTS，见 `.nvmrc`）
- pnpm >= 9（推荐 10.5.2，见 `packageManager`）

```bash
# 1. 安装依赖（自动执行 prisma generate）
pnpm install

# 2. 配置环境变量
cp .env.example .env
# 编辑 .env，至少填写一个模型供应商密钥（如 DEEPSEEK_API_KEY）与 JWT_SECRET

# 3. 初始化数据库
pnpm db:push

# 4. 可选：初始化演示用户、公开项目与评论
pnpm db:seed

# 5. 启动开发服务器
pnpm dev
```

访问 http://localhost:3000。

### 生产构建

```bash
pnpm build
pnpm start
```

### 评审快速体验（3 分钟）

1. 启动服务（Docker Compose 或 `pnpm dev`），确保至少配置了一个模型供应商密钥；
2. 注册账号，进入 `/tool` 或 `/business`；
3. 点击「填入示例」→「创新合成」，观察五阶段 Agent 时间线；
4. 切换「依据 / 质检 / 架构图 / 知识库」标签，查看检索得分、质量评分与架构图；
5. 在「知识库」标签点击「运行评测」，查看 Recall@3/6/10、HitRate、MRR、Precision@6、nDCG@6 与拒答准确率；
6. 在方案下方追加补充需求，验证迭代会重新执行 Agent 并刷新质检与架构图；
7. 打开「个人主页 → AI 审计」，查看模型路由、Token 消耗、自动切换次数与模型评测；
8. 在「个人主页」将项目设为公开，返回首页查看「社区精选」，进入项目评论区并点击头像查看他人公开主页。

> 演示账号（Docker / 一键脚本默认初始化，可用 `SEED_DEMO_DATA=false` 关闭；离线包已预置）：`linxiaoman` / `chenyiming` / `suqing` / `zhouye`，密码统一为 `demo1234`。
>
> 永久测试账号：`test` / `test1234`。三种运行方式在初始化时都会确保该账号存在，与演示数据开关无关；并固定保存 4 个示例方案（工具创新、创业创新各 2 个，各自公开 1 个、私有 1 个），可直接体验个人主页、社区与方案执行工作区。

### 开发与测试

```bash
pnpm lint               # ESLint
pnpm test               # Vitest 单元测试
pnpm test:coverage      # 单元测试 + 覆盖率阈值（60% 行覆盖）
pnpm exec tsc --noEmit
pnpm build              # 生产构建
pnpm e2e:install        # 首次安装 Playwright Chromium
pnpm e2e                # Playwright 端到端测试（需先 pnpm build）
```

CI 拆分为 `verify`（迁移 / 类型 / 覆盖率 / Lint / 构建）与 `e2e`（Playwright）两个 job，并缓存 pnpm 与浏览器。

---

## 🐳 Docker 部署（推荐）

### 方式一：Docker Compose

```bash
cp .env.docker.example .env.docker
# 编辑 .env.docker：填写 DEEPSEEK_API_KEY，并将 JWT_SECRET 改为随机长字符串
docker compose up -d --build

# 查看状态与健康检查
docker compose ps
curl http://localhost:3000/api/health
```

Compose 会：

- 构建生产镜像（多阶段构建，非 root 用户运行）；
- 启动时自动执行 `prisma db push`；
- 将 SQLite 数据挂载到命名卷 `creative-prototype-assistant-data`，重启不丢数据；
- 每 30 秒执行一次 `/api/health` 健康检查。

### 方式二：docker run

```bash
docker build -t creative-prototype-assistant:1.0.0 .

docker run -d --name creative-assistant -p 3000:3000 \
  --env-file .env.docker \
  -v creative-data:/app/data \
  creative-prototype-assistant:1.0.0
```

容器内 `DATABASE_URL` 默认 `file:/app/data/prod.db`，请确保数据目录挂载到持久卷。

### 常用命令

```bash
docker compose logs -f app        # 查看日志
docker compose restart app        # 重启
docker compose down               # 停止（保留数据卷）
docker compose down -v            # 停止并删除数据（谨慎）
```

---

## 🔑 环境变量

| 变量名 | 必填 | 说明 | 示例 |
| --- | --- | --- | --- |
| `DATABASE_URL` | 是 | SQLite 文件路径（Docker 内为 `/app/data/prod.db`） | `file:./dev.db` |
| `DEEPSEEK_API_KEY` | 否* | DeepSeek 密钥（默认主供应商） | 在 platform.deepseek.com 申请 |
| `DASHSCOPE_API_KEY` | 否* | 通义千问密钥 | 阿里云百炼 / DashScope |
| `ZHIPU_API_KEY` | 否* | 智谱 GLM 密钥（GLM-4-Flash 免费） | open.bigmodel.cn |
| `MOONSHOT_API_KEY` | 否* | Kimi（Moonshot）密钥 | platform.moonshot.cn |
| `DOUBAO_API_KEY` | 否* | 豆包 / 火山方舟密钥 | 火山方舟控制台 |
| `QIANFAN_API_KEY` | 否* | 文心一言 / 百度千帆密钥 | 百度智能云千帆 |
| `HUNYUAN_API_KEY` | 否* | 腾讯混元密钥 | 腾讯云控制台 |
| `SPARK_API_KEY` | 否* | 讯飞星火密钥 | 讯飞开放平台 |
| `MINIMAX_API_KEY` | 否* | MiniMax 密钥 | platform.minimaxi.com |
| `STEPFUN_API_KEY` | 否* | 阶跃星辰密钥 | platform.stepfun.com |
| `YI_API_KEY` | 否* | 零一万物密钥 | platform.lingyiwanwu.com |
| `BAICHUAN_API_KEY` | 否* | 百川智能密钥 | platform.baichuan-ai.com |
| `SENSENOVA_API_KEY` | 否* | 商汤日日新密钥 | platform.sensenova.cn |
| `SILICONFLOW_API_KEY` | 否* | 硅基流动密钥（聚合多种模型） | cloud.siliconflow.cn |
| `CUSTOM_API_KEY` / `CUSTOM_BASE_URL` / `CUSTOM_MODEL` | 否* | 自定义 OpenAI 兼容平台 | 需同时填写地址与模型 |
| `OLLAMA_BASE_URL` | 否* | 本地 Ollama 地址，填写即启用 | `http://host.docker.internal:11434/v1` |
| `AI_PROVIDER_ORDER` | 否 | 供应商优先级与白名单，逗号分隔 | `deepseek,qwen,zhipu,moonshot` |
| `AI_DISABLE_FALLBACK` | 否 | 关闭自动切换，仅用第一个供应商 | `true` / `false` |
| `AI_FAILOVER_DEMO` | 否 | 故障注入演示：首选供应商强制返回 401，验证自动切换 | `1` |
| `AI_FIRST_TOKEN_TIMEOUT_MS` | 否 | 流式生成首 Token 超时时间（毫秒） | `20000` |
| `TAVILY_API_KEY` | 否 | 联网搜索工具密钥（启用 `web_search`） | 在 tavily.com 申请 |
| `JWT_SECRET` | 是 | JWT 签名密钥（生产务必修改） | `openssl rand -base64 48` |
| `API_KEY_ENCRYPTION_SECRET` | 否 | 用户自带 Key 的加密密钥；留空复用 `JWT_SECRET` | `openssl rand -base64 48` |
| `MCP_API_KEY` | 否 | 外部 MCP 客户端调用 `/api/mcp` 的密钥 | 留空时使用站内登录会话 |
| `MCP_EXTERNAL_SERVERS` | 否 | Agent 可调用的外部 MCP 服务列表（JSON 数组，含 name / url / 可选 apiKey） | `[{"name":"docs","url":"https://example.com/mcp"}]` |
| `ALLOW_PRIVATE_PROVIDER_URLS` | 否 | 允许连接本地 / 内网模型或 MCP 地址（默认仅 HTTPS 公网，防 SSRF） | `true` / `false` |
| `MCP_DEMO_HOST` / `MCP_DEMO_PORT` | 否 | 本地 MCP 演示服务监听地址（仅 `pnpm mcp:demo` 使用） | `127.0.0.1` / `8787` |
| `SEED_DEMO_DATA` | 否 | 启动时初始化演示用户、项目与评论 | `true` / `false` |
| `PORT` | 否 | 服务端口 | `3000` |
| `DATA_DIR` | 否 | Docker 数据目录（仅容器入口使用） | `/app/data` |
| `VISION_MODEL` | 否 | 视觉模型名称，用于参考图理解 | `qwen-vl-max` / `glm-4v-flash` |
| `VISION_BASE_URL` | 否 | 视觉模型兼容地址 | — |
| `VISION_API_KEY` | 否 | 视觉模型密钥（默认复用供应商密钥） | — |
| `AUDIO_TRANSCRIBE_API_KEY` | 否 | 音频转写服务密钥（OpenAI 兼容 `/audio/transcriptions`）；未配置时手动填写转写文本 | — |
| `AUDIO_TRANSCRIBE_BASE_URL` | 否 | 音频转写服务地址 | `https://api.openai.com/v1` |
| `AUDIO_TRANSCRIBE_MODEL` | 否 | 音频转写模型 | `whisper-1` |
| `AUDIO_TRANSCRIBE_LANGUAGE` | 否 | 转写语言提示，留空自动识别 | `zh` |

> \* 至少配置一个文本模型供应商。所有供应商均支持 `<前缀>_BASE_URL` 与 `<前缀>_MODEL` 覆盖默认值（如 `ZHIPU_BASE_URL`、`ZHIPU_MODEL`）。未配置视觉模型时，图片输入自动降级，文本生成与架构图不受影响。
>
> 依赖清单：`package.json` + `pnpm-lock.yaml`；Node.js 版本见 `.nvmrc`（20）与 `package.json` 的 `engines` 字段。

---

## 🔌 主要接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/api/agent/generate` | Agent 生成，SSE 推送阶段 / Token / 依据 / 工具 / 质检事件 |
| POST | `/api/chat` | 快速生成、方案迭代 |
| POST | `/api/assistant` | 悬浮助手问答与图片识别（携带历史/当前页面；未接 AI 时返回离线提示与导航兜底） |
| GET/POST | `/api/execution/workspaces` | 执行工作区列表 / 为方案创建或打开工作区 |
| GET/DELETE | `/api/execution/workspaces/[id]` | 工作区详情（任务、打卡检验、资料库）/ 删除工作区 |
| POST | `/api/execution/workspaces/[id]/tasks` | 手动添加执行任务 |
| POST | `/api/execution/workspaces/[id]/tasks/generate` | AI 拆解方案任务（失败自动降级本地提取） |
| DELETE | `/api/execution/tasks/[id]` | 删除执行任务 |
| POST | `/api/execution/tasks/[id]/checkin` | 任务打卡并检验执行成果（AI 优先，本地规则降级） |
| GET/POST | `/api/execution/workspaces/[id]/materials` | 工作区资料列表 / 新增链接或笔记资料 |
| POST | `/api/execution/workspaces/[id]/materials/upload` | 上传文件（PDF / Word / 文本 / 图片等）到工作区资料库 |
| PATCH/DELETE | `/api/execution/materials/[id]` | 更新 / 删除工作区资料 |
| POST | `/api/knowledge` | 混合检索调试（返回双通道得分） |
| GET | `/api/knowledge` | 知识库统计信息 |
| POST | `/api/knowledge/evaluate` | RAG 100 条标注集评测与四通道消融（默认复用 10 分钟缓存，`?force=1` 强制刷新） |
| GET/POST | `/api/courses` | 课程列表 / 教师建课（生成 6 位邀请码） |
| POST | `/api/courses/join` | 学生凭邀请码加入课程 |
| GET/PATCH/DELETE | `/api/courses/[id]` | 课程详情与过程指标 / 更新 / 删除（按教师或成员角色鉴权） |
| POST | `/api/courses/[id]/briefing` | 教师生成 AI 导师简报（模型不可用时自动降级本地规则） |
| GET | `/api/courses/[id]/report` | 教师导出过程评估 Markdown 报告 |
| GET/POST/DELETE | `/api/keys` | 用户自带 API Key 的摘要 / 加密保存 / 删除 |
| POST | `/api/keys/test` | 用用户自己的 Key 发起一次最小调用验证可用性 |
| GET/POST | `/api/resources` | 资源列表 / 上传并抽取文本切块 |
| DELETE | `/api/resources/[id]` | 删除自己的资源 |
| GET | `/api/resources/[id]/file` | 预览或下载自己的原始文件（需登录） |
| GET | `/api/agent/audit` | AI 调用审计与用量统计 |
| GET | `/api/agent/evaluation` | 当前用户 Agent 自修订 A/B 评测汇总与运行轨迹 |
| GET | `/api/agent/models` | 多供应商路由状态（脱敏） |
| POST | `/api/agent/models/evaluate` | 运行模型质量评测（结构化 / 工具 / 引用） |
| GET | `/api/evaluation/offline` | 离线能力基准（安全 / 多模态 / 音视频 / Agent 决策 / Critic 自修订） |
| GET | `/api/health` | 健康检查（数据库、知识库、模型配置） |
| GET/POST | `/api/plans` | 方案列表 / 保存（含 `visibility` 公开状态） |
| GET/PATCH/DELETE | `/api/plans/[id]` | 方案详情 / 迭代与公开切换 / 删除（公开方案他人可读） |
| GET/POST | `/api/comments` | 评论列表 / 发布（公开方案开放，私有方案仅作者） |
| DELETE | `/api/comments/[id]` | 删除评论（评论作者或方案作者） |
| POST/DELETE | `/api/comments/[id]/like` | 点赞 / 取消点赞评论 |
| POST/DELETE | `/api/comments/[id]/favorite` | 收藏 / 取消收藏评论 |
| GET | `/api/profile/reactions?type=like\|favorite` | 我点赞 / 收藏的评论 |
| GET | `/api/comments/community` | 公开项目社区最新讨论（支持 `mode=tool|business` 过滤） |
| GET/POST | `/api/mcp` | MCP 服务发现 / JSON-RPC 2.0 工具调用 |
| POST | `/api/media/transcribe` | 可选音频转写（OpenAI 兼容接口），未配置时返回降级提示 |

SSE 事件协议见 [docs/04-AI技术方案.md](docs/04-AI技术方案.md) 与 `src/lib/agent/types.ts`。

---

## 🗂️ 项目结构

```
.
├── prisma/
│   ├── schema.prisma            # 用户 / 方案 / 评论 / 资源 / 执行 / 课程 / 审计等数据模型
│   ├── migrations/              # 9 个迁移（含性能索引）
│   └── seed.mjs                 # 演示用户 / 公开项目 / 评论 / 演示课程初始化
├── src/
│   ├── app/
│   │   ├── api/
│   │   │   ├── agent/           # Agent SSE、审计、模型评测与 A/B 数据
│   │   │   ├── assistant/       # 全局悬浮助手（fastPath / 图片识别）
│   │   │   ├── knowledge/       # 检索与 RAG 评测
│   │   │   ├── resources/       # 资源库上传 / 列表 / 文件
│   │   │   ├── execution/       # 执行工作区、任务打卡与资料库
│   │   │   ├── courses/         # 课程、邀请码、导师简报与过程报告
│   │   │   ├── evaluation/      # 离线能力基准
│   │   │   ├── chat/ plans/ comments/ auth/ users/ media/ keys/ mcp/ health/
│   │   ├── login/ home/ tool/ business/ execution/ evaluation/ courses/
│   │   ├── resources/ profile/ plans/[id]/ users/[id]/   # 页面
│   │   ├── error.tsx / loading.tsx
│   ├── components/
│   │   ├── plan-workspace.tsx / plan-input-panel.tsx   # 工作台与输入区
│   │   ├── agent-timeline.tsx / agent-revision-panel.tsx
│   │   ├── execution-workspace.tsx / execution-task-card.tsx / execution-material-library.tsx
│   │   ├── course-center.tsx / course-member-panel.tsx
│   │   ├── evaluation-center.tsx / offline-benchmark-panel.tsx
│   │   ├── floating-assistant.tsx / home-hero.tsx / home-directory.tsx / home-carousel.tsx
│   │   ├── media-input.tsx / multimodal-insight.tsx / voice-input-button.tsx
│   │   └── ui/                  # shadcn/ui 基础组件
│   ├── lib/
│   │   ├── agent/ ai/ rag/ resources/ execution/ course/ evaluation/ multimodal/ mcp/ security/
│   │   ├── assistant-faq.ts / assistant-image.ts / safety.ts / trust.ts
│   │   ├── crypto.ts / plan-access.ts / validation.ts / rate-limit.ts / auth.ts / db.ts
│   └── middleware.ts
├── scripts/                     # 一键脚本、离线打包、性能预算与 MCP 演示服务
├── docs/                        # 16 份技术文档
├── Dockerfile / docker-compose.yml
└── .env.example / .env.docker.example
```

---

## 🧪 验证

```bash
# 类型检查与构建
pnpm exec tsc --noEmit
pnpm build

# 健康检查
curl http://localhost:3000/api/health

# 知识库检索
curl -b cookie.txt -H 'Content-Type: application/json' \
  -d '{"query":"小团队如何做 RAG 与排期","topK":4}' \
  http://localhost:3000/api/knowledge
```

功能验收路径：

1. 注册登录，进入 `/tool` 或 `/business`；
2. 点击「填入示例」→「创新合成」，观察五阶段时间线；
3. 切换「依据 / 质检 / 架构图 / 知识库」标签查看中间产物；
4. 生成完成后自动保存，个人主页可查看历史方案与「AI 审计」；
5. 在个人主页切换项目「公开 / 私有」，公开后可在首页「社区精选」与他人公开主页看到；
6. 进入公开项目评论区，发表项目分享或技术提问，点击评论者头像验证公开主页跳转；
7. 提交含注入指令的输入，验证安全拦截。

---

## 🎯 评分点对照表

| 评分维度 | 评审关注 | 本项目证据 |
| --- | --- | --- |
| 需求与完成度 | 痛点真实、闭环完整 | 工具 / 创业双模式、五阶段 Agent、生成 → 保存 → 迭代 → 评论闭环 |
| AI 技术深度 | RAG / Agent / 工具 / 多模态是否真实落地 | 30 篇知识库、100 条评测集、四通道检索消融、离线安全/多模态/决策/Critic 自修订基准、引用回查、Function Calling、MCP Server/Client + 演示服务、视觉输入、多供应商故障转移 |
| 工程质量 | 可测试、可部署、可维护 | 237 个单测（34 个文件）、60% 覆盖率阈值、10 条 Playwright E2E、性能预算门禁、Prisma 迁移（含性能索引）、CI 双 job、Docker |
| 体验设计 | 响应式、状态完整、可访问 | sm / md / lg 断点、骨架屏、空态 / 错误态、键盘焦点与 aria-label |
| 安全合规 | 输入输出治理、隐私、审计 | 注入检测、PII 脱敏、引用校验、限流、审计日志、AI 生成声明 |
| 材料表达 | 文档、演示、答辩 | README 架构图、[评审速览](docs/11-评审速览.md)、评分点对照、演示脚本 |

## 📚 文档

- [01 项目概述](docs/01-项目概述.md)
- [02 需求分析](docs/02-需求分析.md)
- [03 系统架构设计](docs/03-系统架构设计.md)
- [04 AI 技术方案](docs/04-AI技术方案.md)
- [05 核心功能实现](docs/05-核心功能实现.md)
- [06 测试与部署](docs/06-测试与部署.md)
- [07 创新点说明](docs/07-创新点说明.md)
- [08 总结与展望](docs/08-总结与展望.md)
- [09 评审体验指南](docs/09-评审体验指南.md)
- [10 MCP 接入说明](docs/10-MCP接入说明.md)
- [11 评审速览](docs/11-评审速览.md)
- [12 自带 API Key 与资源库使用教程](docs/12-APIKey与资源库使用教程.md)
- [13 商业模式与创新说明](docs/13-商业模式与创新说明.md)
- [14 试点方案与效果评估](docs/14-试点方案与效果评估.md)
- [15 性能与前端重构报告](docs/15-性能与前端重构报告.md)
- [16 公开基准与评测报告](docs/16-公开基准与评测报告.md)

---

## 👥 团队信息

| 属性 | 内容 |
| --- | --- |
| 所在学校 | 百色学院 |
| 指导老师 | 蒋源、武桂红 |
| 队员 | 杨祖欢、李志林、杨健华 |

> 仓库地址：<https://github.com/yzhldp/ai-web>（Public，可直接评审访问）。

---

## 📄 开源协议

本项目采用「仅供学习交流」许可，详见 [LICENSE](LICENSE)。
