/**
 * 演示数据初始化脚本
 * 创建几位演示用户、公开/私有项目与评论区交流内容，便于直接体验
 * 社区与公开主页功能。脚本可重复执行，不会覆盖已有数据。
 *
 * 运行方式：node prisma/seed.mjs（Docker 启动时自动执行）
 * 演示账号密码统一为：demo1234
 */
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { TEST_ACCOUNT, ensureTestAccount } from "./test-account.mjs";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "demo1234";

const USERS = [
  { id: "demo-user-linxiaoman", username: "linxiaoman", nickname: "林小满" },
  { id: "demo-user-chenyiming", username: "chenyiming", nickname: "陈一鸣" },
  { id: "demo-user-suqing", username: "suqing", nickname: "苏晴" },
  { id: "demo-user-zhouye", username: "zhouye", nickname: "周野" },
];

const PLANS = [
  {
    id: "demo-plan-inspiration",
    userId: "demo-user-linxiaoman",
    mode: "tool",
    visibility: "public",
    painPoint:
      "脑子里每天冒出很多零散想法，记在备忘录里就再也没打开过，很难判断哪个值得做。",
    demand:
      "希望有一个工具能把碎片想法自动归类、补全，并给出可执行的第一步，而不是只做简单记录。",
    idea:
      "像「灵感卡片」一样，输入一句话就生成项目雏形卡片，支持公开分享给社区伙伴一起讨论。",
    content: `# 灵感卡片 · 碎片想法聚合器

## 一、项目定位

面向独立开发者和学生创客的「碎片想法 → 可执行雏形」工具。用户只需输入一句零散灵感，系统自动补齐目标用户、核心功能、技术方案与第一步行动清单。

## 二、目标用户

- 经常记录想法但缺少落地方法的独立开发者；
- 参加黑客松、创新创业比赛的学生团队；
- 需要快速验证方向的产品经理。

## 三、核心功能

1. **灵感速记**：一句话输入，自动提取关键词与场景；
2. **雏形补全**：基于领域知识库补全功能模块、技术选型与风险点；
3. **行动清单**：拆出 3 天内可完成的第一步；
4. **公开分享**：将成熟想法设为公开，接受社区评论与技术提问。

## 四、技术方案

- 前端：Next.js 14 App Router + Tailwind CSS；
- 后端：Route Handlers + Prisma + SQLite；
- AI：多供应商路由（DeepSeek 为主，失败自动切换），配合 RAG 检索增强；
- 检索：中文二元分词 + BM25 与稀疏向量混合召回。

## 五、迭代计划

- 第 1 周：完成输入与卡片生成闭环；
- 第 2 周：接入公开主页与评论区；
- 第 3 周：补充行动清单与导出能力。`,
  },
  {
    id: "demo-plan-textbook",
    userId: "demo-user-chenyiming",
    mode: "tool",
    visibility: "public",
    painPoint:
      "毕业季二手书交易价格全靠感觉，卖家怕卖亏、买家怕买贵，沟通成本很高。",
    demand:
      "希望根据书籍品相、专业、供需情况给出一个双方都能接受的参考价。",
    idea:
      "做一个校园二手书智能定价助手，拍照识别品相，结合同校历史成交价给出报价区间。",
    content: `# 校园二手书智能定价助手

## 项目简介

面向高校毕业季的二手书交易定价工具。通过「品相选择 + 图片辅助识别 + 同校历史成交价」三层信息，给出合理的价格区间，降低买卖双方沟通成本。

## 核心功能

- 扫码 / 搜索录入书名与版次；
- 品相分级：全新、少量笔记、划线较多、缺页；
- 图片辅助识别书页磨损与笔记密度；
- 输出建议报价区间与成交概率。

## 技术要点

- 视觉模型负责品相辅助判断；
- 规则引擎叠加专业热度、供需比与时间衰减；
- 所有定价依据可解释，避免「黑箱报价」。

## 冷启动策略

先聚合校内二手群的历史成交截图，人工标注 200 条作为种子数据，再逐步替换为真实成交记录。`,
  },
  {
    id: "demo-plan-kitchen",
    userId: "demo-user-suqing",
    mode: "business",
    visibility: "public",
    painPoint:
      "社区里很多独居年轻人想自己做饭，但厨房设备不全、买菜份量难控制，外卖成本又高。",
    demand:
      "希望有一个共享厨房空间，按次预约，提供基础厨具与食材包，还能顺便认识邻居。",
    idea:
      "社区共享厨房 + 食材包订阅 + 周末料理社交活动，按次收费并推出月度会员。",
    content: `# 社区共享厨房创业计划

## 一、机会洞察

独居青年「想做饭但缺设备、缺搭子、怕浪费」的需求长期存在，而社区闲置商业空间成本相对可控。

## 二、产品形态

- **共享厨房**：按小时预约，配置基础灶具、烤箱与清洗区；
- **食材包**：与周边生鲜店合作，按菜谱提供小份净菜；
- **料理社交**：周末主题料理课与邻里拼餐活动。

## 三、收入模型

1. 厨房按时段收费；
2. 食材包与厨具租赁分成；
3. 月度会员（含固定时段与活动优先报名）；
4. 品牌合作与料理课程。

## 四、合规与风险

- 明确食品安全责任与清洁消毒流程；
- 购买公众责任险；
- 与社区物业签订场地协议，避免扰民投诉；
- 建立预约信用分，减少爽约。`,
  },
  {
    id: "demo-plan-lab",
    userId: "demo-user-zhouye",
    mode: "tool",
    visibility: "public",
    painPoint:
      "实验室设备预约靠群里接龙，巡检靠纸质表格，经常出现时间冲突和漏检。",
    demand:
      "希望有统一的预约与巡检系统，能实时看到设备状态，异常自动提醒负责人。",
    idea:
      "设备二维码 + 预约日历 + 巡检任务 + 异常上报，做成轻量化的实验室设备管理工具。",
    content: `# 实验室设备预约与巡检系统

## 背景

高校实验室设备种类多、使用频率高，传统群接龙预约与纸质巡检存在冲突、漏检和追溯困难等问题。

## 功能设计

- 设备二维码：扫码查看状态、预约与报修；
- 预约日历：按时间段锁定，冲突自动拦截；
- 巡检任务：按周期自动生成，支持拍照留痕；
- 异常上报：超时未处理自动升级提醒负责人。

## 技术实现

- 前端：响应式 Web，移动端扫码即用；
- 后端：定时任务生成巡检计划，消息队列处理提醒；
- 权限：学生 / 管理员 / 设备负责人三级角色。

## 落地路径

先在单个实验室试点，跑通预约与巡检闭环后，再推广到学院其他实验室。`,
  },
  {
    id: "demo-plan-private-notes",
    userId: "demo-user-linxiaoman",
    mode: "business",
    visibility: "private",
    painPoint: "个人知识库整理成本高，付费社群运营缺少系统化工具。",
    demand: "希望有一套私域知识付费社群的运营方案。",
    idea: "先做小范围内测，暂不公开。",
    content: `# 个人知识库付费社群（筹备中）

这是一个尚未公开的筹备方案，仅作者本人可见。

- 目标：把个人知识库沉淀为可订阅的内容产品；
- 模式：年度订阅 + 每月直播答疑；
- 状态：需求验证阶段，暂不对外公开。`,
  },
];

const COMMENTS = [
  {
    id: "demo-comment-1",
    planId: "demo-plan-inspiration",
    userId: "demo-user-chenyiming",
    content:
      "分享一个我在做的项目：校园二手书智能定价助手，用视觉模型辅助判断品相。看到你方案里的多供应商自动故障转移很感兴趣，想请教一下，是只在首 Token 之前切换，还是生成过程中也会切换？",
    createdAt: "2026-11-11T10:12:00+08:00",
  },
  {
    id: "demo-comment-2",
    planId: "demo-plan-inspiration",
    userId: "demo-user-linxiaoman",
    content:
      "@陈一鸣 首 Token 之前失败会无缝切换下一家；一旦已经开始输出就不再切换，避免内容重复。非流式调用则遇到超时、报错或非法 JSON 都会自动换供应商。二手书项目如果需要图片理解，建议优先选支持视觉的供应商。",
    createdAt: "2026-11-11T10:26:00+08:00",
  },
  {
    id: "demo-comment-3",
    planId: "demo-plan-inspiration",
    userId: "demo-user-suqing",
    content:
      "技术提问：RAG 为什么选择 BM25 + 稀疏向量，而不是直接上向量数据库？团队规模不大时维护成本会不会更高？",
    createdAt: "2026-11-11T14:05:00+08:00",
  },
  {
    id: "demo-comment-4",
    planId: "demo-plan-inspiration",
    userId: "demo-user-linxiaoman",
    content:
      "@苏晴 主要是部署成本考虑。中文二元分词 + 2048 维稀疏向量可以完全跑在 SQLite 这一层，Docker 单机就能启动，不用额外维护向量库；评测里 Recall@6 足够支撑方案生成。数据量再大时可以平滑替换成 pgvector。",
    createdAt: "2026-11-11T14:31:00+08:00",
  },
  {
    id: "demo-comment-5",
    planId: "demo-plan-inspiration",
    userId: "demo-user-zhouye",
    content:
      "分享我的实验室设备预约与巡检系统，也用了类似的「任务拆解 + 异常升级」思路。你这个五阶段 Agent 的时间线可视化很有参考价值，准备抄作业做一个巡检流程版本。",
    createdAt: "2026-11-12T09:18:00+08:00",
  },
  {
    id: "demo-comment-6",
    planId: "demo-plan-textbook",
    userId: "demo-user-suqing",
    content:
      "二手书定价最难的是品相标准化，每个人对「少量笔记」的理解都不一样。你准备怎么让买卖双方对品相有一致的预期？",
    createdAt: "2026-11-12T11:02:00+08:00",
  },
  {
    id: "demo-comment-7",
    planId: "demo-plan-textbook",
    userId: "demo-user-chenyiming",
    content:
      "@苏晴 目前的思路是固定 4 档品相 + 每档配示例图，再用图片识别笔记密度做辅助校准；如果图片和用户选择差异较大，会提示重新确认，尽量避免争议。",
    createdAt: "2026-11-12T11:20:00+08:00",
  },
  {
    id: "demo-comment-8",
    planId: "demo-plan-textbook",
    userId: "demo-user-linxiaoman",
    content:
      "建议再加一个「同校近 30 天成交价」维度，专业热门程度对价格影响很大。我们学校计算机类教材毕业季基本不打折，冷门专业课反而要降价才能出。",
    createdAt: "2026-11-12T13:40:00+08:00",
  },
  {
    id: "demo-comment-9",
    planId: "demo-plan-kitchen",
    userId: "demo-user-zhouye",
    content:
      "共享厨房的食品安全责任怎么划分？如果用户自己带食材、自己烹饪，场地方还需要承担哪些责任？方案里的合规部分写得很细，想听听你的落地考虑。",
    createdAt: "2026-11-13T09:05:00+08:00",
  },
  {
    id: "demo-comment-10",
    planId: "demo-plan-kitchen",
    userId: "demo-user-suqing",
    content:
      "@周野 我们计划把「场地提供」和「食材供应」分开：自带食材只收场地费，签署操作规范告知书；食材包由合作方提供并承担相应责任。同时购买公众责任险，清洁消毒流程上墙留痕。",
    createdAt: "2026-11-13T09:34:00+08:00",
  },
  {
    id: "demo-comment-11",
    planId: "demo-plan-lab",
    userId: "demo-user-chenyiming",
    content:
      "设备巡检的异常上报准备用 WebSocket 还是轮询？实验室网络有时候不稳定，实时性要求不高的话轮询可能更省心。",
    createdAt: "2026-11-13T15:22:00+08:00",
  },
  {
    id: "demo-comment-12",
    planId: "demo-plan-lab",
    userId: "demo-user-zhouye",
    content:
      "@陈一鸣 预约冲突用轮询就够了，异常上报准备走 WebSocket + 失败重连，超时未处理再落库补偿。网络不稳定时降级为定时拉取，保证消息最终可达。",
    createdAt: "2026-11-13T15:48:00+08:00",
  },
  {
    id: "demo-comment-13",
    planId: "demo-plan-kitchen",
    userId: "demo-user-chenyiming",
    content:
      "分享一个我做过的校园团购项目：最难的是获客，前三个月基本靠社群。想请教共享厨房的单店获客成本准备怎么估算？",
    createdAt: "2026-11-14T10:05:00+08:00",
  },
  {
    id: "demo-comment-14",
    planId: "demo-plan-kitchen",
    userId: "demo-user-suqing",
    content:
      "@陈一鸣 我们按「周边 1.5 公里 + 社区活动」估算，首批通过物业合作和周末料理体验课获客，单个会员的获客成本控制在 30 元以内，再用月卡提高复购。",
    createdAt: "2026-11-14T10:32:00+08:00",
  },
  {
    id: "demo-comment-15",
    planId: "demo-plan-kitchen",
    userId: "demo-user-linxiaoman",
    content:
      "这个模式可以再加一条「企业团建料理」的 B 端收入线，工作日白天厨房闲置率高，正好用团建活动填补。",
    createdAt: "2026-11-14T11:10:00+08:00",
  },
  {
    id: "demo-comment-16",
    planId: "demo-plan-inspiration",
    userId: "demo-user-linxiaoman",
    parentId: "demo-comment-1",
    content:
      "回复得很具体。补充一点：卡片合并时可以先做「相似度提示」而不是自动合并，把最终决定权留给用户，体验会更可控。",
    createdAt: "2026-11-14T12:05:00+08:00",
  },
];

/** 演示点赞：让林小满的个人主页有内容可展示 */
const LIKES = [
  {
    id: "demo-like-1",
    commentId: "demo-comment-4",
    userId: "demo-user-linxiaoman",
    createdAt: "2026-11-13T10:00:00+08:00",
  },
  {
    id: "demo-like-2",
    commentId: "demo-comment-7",
    userId: "demo-user-linxiaoman",
    createdAt: "2026-11-13T10:05:00+08:00",
  },
  {
    id: "demo-like-3",
    commentId: "demo-comment-13",
    userId: "demo-user-linxiaoman",
    createdAt: "2026-11-14T10:20:00+08:00",
  },
  {
    id: "demo-like-4",
    commentId: "demo-comment-1",
    userId: "demo-user-suqing",
    createdAt: "2026-11-12T09:30:00+08:00",
  },
];

/** 演示收藏：让林小满的个人主页有内容可展示 */
const FAVORITES = [
  {
    id: "demo-favorite-1",
    commentId: "demo-comment-9",
    userId: "demo-user-linxiaoman",
    createdAt: "2026-11-13T12:00:00+08:00",
  },
  {
    id: "demo-favorite-2",
    commentId: "demo-comment-14",
    userId: "demo-user-linxiaoman",
    createdAt: "2026-11-14T11:00:00+08:00",
  },
  {
    id: "demo-favorite-3",
    commentId: "demo-comment-12",
    userId: "demo-user-chenyiming",
    createdAt: "2026-11-13T16:00:00+08:00",
  },
];

/** 演示试点班级：林小满作为课程教师，三位同学作为学生成员 */
const COURSES = [
  {
    id: "demo-course-innovation-pilot",
    name: "创新创业实践 · 2026 秋季试点班",
    description:
      "面向高校创新创业课程的试点班级：学生完成项目方案设计后，在方案执行工作区拆解任务并打卡验收，教师通过过程数据与 AI 检验记录进行过程性评估。",
    inviteCode: "PILOT26",
    ownerId: "demo-user-linxiaoman",
    createdAt: "2026-11-01T08:00:00+08:00",
    members: [
      { id: "demo-course-member-chenyiming", userId: "demo-user-chenyiming", joinedAt: "2026-11-02T09:00:00+08:00" },
      { id: "demo-course-member-suqing", userId: "demo-user-suqing", joinedAt: "2026-11-02T09:10:00+08:00" },
      { id: "demo-course-member-zhouye", userId: "demo-user-zhouye", joinedAt: "2026-11-03T10:00:00+08:00" },
    ],
  },
];

/** 演示执行工作区与打卡记录：用于展示课程过程评估指标 */
const EXECUTION_WORKSPACES = [
  {
    id: "demo-ws-textbook",
    userId: "demo-user-chenyiming",
    planId: "demo-plan-textbook",
    title: "校园二手书智能定价助手",
    mode: "tool",
    tasks: [
      {
        id: "demo-task-textbook-1",
        title: "完成品相分级规则与示例图",
        description: "输出 4 档品相标准、对应示例图与判定说明。",
        phase: "需求验证",
        tutorial: "先整理买卖双方最容易产生争议的品相描述，再为每一档准备示例图和判定标准。",
        steps: ["列出常见品相争议场景", "确定 4 档品相标准", "为每档补充示例图与说明"],
        sortOrder: 0,
        status: "completed",
        checkins: [
          {
            id: "demo-checkin-textbook-1",
            note: "完成 4 档品相标准与示例图，并用 12 本教材样本做了标注验证。",
            evidenceUrl: "https://example.com/textbook-grade",
            score: 88,
            passed: true,
            summary: "品相分级规则清晰，示例图覆盖了主要争议场景。",
            strengths: ["4 档标准可操作性强", "示例图与判定说明对应完整"],
            suggestions: ["补充缺页与涂写面积的量化阈值"],
            createdAt: "2026-11-12T10:30:00+08:00",
          },
        ],
      },
      {
        id: "demo-task-textbook-2",
        title: "搭建同校历史成交价参考表",
        description: "整理近 30 天同校成交样本，给出报价区间计算规则。",
        phase: "原型开发",
        tutorial: "按课程与版次聚合成交记录，剔除明显异常价格后再计算价格区间。",
        steps: ["汇总历史成交样本", "按专业热度分层", "输出报价区间规则"],
        sortOrder: 1,
        status: "completed",
        checkins: [
          {
            id: "demo-checkin-textbook-2",
            note: "整理 200 条模拟成交记录，完成按专业热度与品相分层的报价区间计算规则。",
            evidenceUrl: "https://example.com/textbook-price",
            score: 92,
            passed: true,
            summary: "定价规则可解释，考虑了专业热度与时间衰减。",
            strengths: ["价格区间计算有清晰依据", "包含异常样本剔除规则"],
            suggestions: ["可以补充冷门专业的保底定价策略"],
            createdAt: "2026-11-16T15:20:00+08:00",
          },
        ],
      },
      {
        id: "demo-task-textbook-3",
        title: "完成小程序发布页原型",
        description: "实现封面拍照、品相选择与建议报价展示的发布流程。",
        phase: "原型开发",
        tutorial: "先用低保真原型验证发布流程，再接入视觉模型判断品相。",
        steps: ["绘制发布页线框图", "实现品相选择交互", "接入建议报价展示"],
        sortOrder: 2,
        status: "todo",
        checkins: [],
      },
    ],
  },
  {
    id: "demo-ws-kitchen",
    userId: "demo-user-suqing",
    planId: "demo-plan-kitchen",
    title: "社区共享厨房创业计划",
    mode: "business",
    tasks: [
      {
        id: "demo-task-kitchen-1",
        title: "完成周边社区需求访谈",
        description: "访谈 10 位社区独居青年与 2 位物业负责人，验证共享厨房需求。",
        phase: "需求验证",
        tutorial: "优先访谈真实目标用户，记录做饭频率、设备缺口与可接受价格带。",
        steps: ["设计 6 个访谈问题", "完成 10 位青年访谈", "汇总关键需求与价格接受度"],
        sortOrder: 0,
        status: "completed",
        checkins: [
          {
            id: "demo-checkin-kitchen-1",
            note: "完成 10 位社区青年与 2 位物业负责人访谈，7 位表示愿意按次预约共享厨房。",
            evidenceUrl: "https://example.com/kitchen-interview",
            score: 86,
            passed: true,
            summary: "访谈样本覆盖目标用户，需求结论有原始记录支撑。",
            strengths: ["访谈记录完整", "给出了可接受价格区间"],
            suggestions: ["补充不同年龄段的偏好差异分析"],
            createdAt: "2026-11-15T14:10:00+08:00",
          },
        ],
      },
      {
        id: "demo-task-kitchen-2",
        title: "测算单店成本与盈亏平衡",
        description: "估算场地改造、设备采购、食材包与人工成本，给出盈亏平衡点。",
        phase: "商业模式",
        tutorial: "按固定成本与可变成本分别测算，重点核对食材损耗与人工排班成本。",
        steps: ["列固定成本清单", "估算单次预约可变成本", "计算盈亏平衡预约次数"],
        sortOrder: 1,
        status: "needs_work",
        checkins: [
          {
            id: "demo-checkin-kitchen-2",
            note: "已完成场地与设备成本估算，但目前只按 100 次月预约做了收入测算。",
            evidenceUrl: "",
            score: 68,
            passed: false,
            summary: "成本项不够完整，缺少食材损耗、人工排班与营销费用。",
            strengths: ["场地与设备成本估算合理"],
            suggestions: ["补充食材损耗率与人工成本", "给出不同预约量下的盈亏平衡测算"],
            createdAt: "2026-11-18T11:40:00+08:00",
          },
        ],
      },
      {
        id: "demo-task-kitchen-3",
        title: "设计周末料理体验课流程",
        description: "规划一场 12 人料理体验课的流程、物料清单与招募文案。",
        phase: "试点运营",
        tutorial: "围绕一次真实活动设计完整流程，确保物料、分工与安全告知齐全。",
        steps: ["确定课程主题与菜单", "列出物料与人员分工", "撰写招募文案"],
        sortOrder: 2,
        status: "todo",
        checkins: [],
      },
    ],
  },
  {
    id: "demo-ws-lab",
    userId: "demo-user-zhouye",
    planId: "demo-plan-lab",
    title: "实验室设备预约与巡检系统",
    mode: "tool",
    tasks: [
      {
        id: "demo-task-lab-1",
        title: "梳理设备预约冲突规则",
        description: "明确时间段锁定、重复预约拦截与候补规则。",
        phase: "需求验证",
        tutorial: "先列出实验室现有预约冲突案例，再转化为可落地的校验规则。",
        steps: ["收集 10 个冲突案例", "定义预约时间粒度", "输出冲突校验规则"],
        sortOrder: 0,
        status: "completed",
        checkins: [
          {
            id: "demo-checkin-lab-1",
            note: "梳理 10 个预约冲突案例，定义 30 分钟预约粒度与设备冲突拦截规则。",
            evidenceUrl: "https://example.com/lab-booking",
            score: 90,
            passed: true,
            summary: "冲突规则覆盖常见场景，边界条件说明清楚。",
            strengths: ["规则来自真实案例", "时间粒度与冲突提示明确"],
            suggestions: ["补充跨实验室设备借用场景"],
            createdAt: "2026-11-14T16:00:00+08:00",
          },
        ],
      },
      {
        id: "demo-task-lab-2",
        title: "完成巡检任务与异常上报原型",
        description: "实现按周期生成巡检任务、拍照留痕与超时上报流程。",
        phase: "原型开发",
        tutorial: "围绕一次完整巡检流程设计页面与状态流转，标注异常升级条件。",
        steps: ["绘制巡检任务列表与详情", "设计拍照留痕入口", "定义超时升级规则"],
        sortOrder: 1,
        status: "completed",
        checkins: [
          {
            id: "demo-checkin-lab-2",
            note: "完成巡检任务列表、拍照留痕与异常上报原型，补充了超时升级负责人提醒。",
            evidenceUrl: "https://example.com/lab-inspection",
            score: 84,
            passed: true,
            summary: "巡检闭环完整，异常升级路径清晰。",
            strengths: ["状态流转完整", "异常上报包含超时升级"],
            suggestions: ["补充离线状态下的本地缓存方案"],
            createdAt: "2026-11-17T17:25:00+08:00",
          },
        ],
      },
    ],
  },
];

async function ensureCourse(data) {
  const exists = await prisma.course.findUnique({
    where: { id: data.id },
    select: { id: true },
  });
  if (exists) return false;
  await prisma.course.create({
    data: {
      id: data.id,
      name: data.name,
      description: data.description,
      inviteCode: data.inviteCode,
      ownerId: data.ownerId,
      createdAt: new Date(data.createdAt),
      members: {
        create: data.members.map((member) => ({
          id: member.id,
          userId: member.userId,
          role: "student",
          joinedAt: new Date(member.joinedAt),
        })),
      },
    },
  });
  return true;
}

async function ensureExecutionWorkspace(data) {
  const exists = await prisma.executionWorkspace.findUnique({
    where: { planId: data.planId },
    select: { id: true },
  });
  if (exists) return false;
  await prisma.executionWorkspace.create({
    data: {
      id: data.id,
      userId: data.userId,
      planId: data.planId,
      title: data.title,
      mode: data.mode,
      tasks: {
        create: data.tasks.map((task) => ({
          id: task.id,
          title: task.title,
          description: task.description,
          phase: task.phase,
          tutorial: task.tutorial,
          steps: JSON.stringify(task.steps),
          materialRefs: "[]",
          sortOrder: task.sortOrder,
          status: task.status,
          checkins: {
            create: task.checkins.map((checkin) => ({
              id: checkin.id,
              note: checkin.note,
              evidenceUrl: checkin.evidenceUrl || null,
              score: checkin.score,
              passed: checkin.passed,
              summary: checkin.summary,
              strengths: JSON.stringify(checkin.strengths),
              suggestions: JSON.stringify(checkin.suggestions),
              source: "ai",
              provider: "deepseek",
              model: "deepseek-chat",
              createdAt: new Date(checkin.createdAt),
            })),
          },
        })),
      },
    },
  });
  return true;
}

async function ensureUser(data, hashedPassword) {
  const exists = await prisma.user.findUnique({ where: { id: data.id } });
  if (exists) return false;
  await prisma.user.create({
    data: { ...data, password: hashedPassword },
  });
  return true;
}

async function ensurePlan(data) {
  const exists = await prisma.projectPlan.findUnique({ where: { id: data.id } });
  if (exists) return false;
  await prisma.projectPlan.create({ data });
  return true;
}

async function ensureComment(data) {
  const exists = await prisma.comment.findUnique({ where: { id: data.id } });
  if (exists) return false;
  await prisma.comment.create({
    data: {
      ...data,
      createdAt: new Date(data.createdAt),
    },
  });
  return true;
}

async function ensureLike(data) {
  const exists = await prisma.commentLike.findUnique({
    where: {
      commentId_userId: { commentId: data.commentId, userId: data.userId },
    },
  });
  if (exists) return false;
  await prisma.commentLike.create({
    data: { ...data, createdAt: new Date(data.createdAt) },
  });
  return true;
}

async function ensureFavorite(data) {
  const exists = await prisma.commentFavorite.findUnique({
    where: {
      commentId_userId: { commentId: data.commentId, userId: data.userId },
    },
  });
  if (exists) return false;
  await prisma.commentFavorite.create({
    data: { ...data, createdAt: new Date(data.createdAt) },
  });
  return true;
}

async function main() {
  const hashedPassword = await bcrypt.hash(DEMO_PASSWORD, 10);

  const testAccount = await ensureTestAccount(prisma);

  let userCount = 0;
  for (const user of USERS) {
    if (await ensureUser(user, hashedPassword)) userCount += 1;
  }

  let planCount = 0;
  for (const plan of PLANS) {
    if (await ensurePlan({ ...plan, hasImage: false })) planCount += 1;
  }

  let commentCount = 0;
  for (const comment of COMMENTS) {
    if (await ensureComment(comment)) commentCount += 1;
  }

  let likeCount = 0;
  for (const like of LIKES) {
    if (await ensureLike(like)) likeCount += 1;
  }

  let favoriteCount = 0;
  for (const favorite of FAVORITES) {
    if (await ensureFavorite(favorite)) favoriteCount += 1;
  }

  let workspaceCount = 0;
  for (const workspace of EXECUTION_WORKSPACES) {
    if (await ensureExecutionWorkspace(workspace)) workspaceCount += 1;
  }

  let courseCount = 0;
  for (const course of COURSES) {
    if (await ensureCourse(course)) courseCount += 1;
  }

  console.log(
    `[seed] 演示数据就绪：新增用户 ${userCount}，公开/私有项目 ${planCount}，评论 ${commentCount}，点赞 ${likeCount}，收藏 ${favoriteCount}，执行工作区 ${workspaceCount}，试点课程 ${courseCount}`
  );
  console.log(
    "[seed] 演示试点班级：创新创业实践 · 2026 秋季试点班（教师 linxiaoman，邀请码 PILOT26，学生 chenyiming / suqing / zhouye）"
  );
  console.log(
    `[seed] 永久测试账号${testAccount.created ? "已创建" : "已存在"}：${TEST_ACCOUNT.username} / ${TEST_ACCOUNT.password}；固定方案 ${testAccount.planCount} 个（工具 / 创业各一公开一私有）`
  );
}

main()
  .catch((error) => {
    console.error("[seed] 演示数据初始化失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
