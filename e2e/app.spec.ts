import { expect, test, type Page } from "@playwright/test";

const PLAN_CONTENT =
  "## 测试方案\n\n这是 E2E 验证内容：输入痛点后生成可执行的项目雏形。\n\n- 需求解析\n- 技术选型\n- 风险清单\n\n引用依据 [1]。";

const ANALYSIS = {
  summary: "E2E 测试项目",
  domain: "教育",
  targetUsers: ["学生"],
  painPoints: ["报名统计混乱"],
  keyFeatures: ["在线报名", "名单导出"],
  constraints: ["小团队"],
  keywords: ["校园", "报名"],
};

const SOURCE = {
  id: "campus-scene#0-0",
  docId: "campus-scene",
  docTitle: "校园场景产品设计",
  category: "行业场景",
  heading: "需求特点",
  content: "校园用户集中、传播快、对价格敏感，常见需求包括社团活动与报名统计。",
  score: 0.82,
  cosine: 0.78,
  bm25: 0.88,
  matched: ["校园", "报名"],
  grounded: true,
};

const QUALITY = {
  dimensions: [
    { name: "需求覆盖度", score: 88, comment: "覆盖核心痛点" },
    { name: "技术可行性", score: 86, comment: "方案可落地" },
    { name: "落地可执行性", score: 84, comment: "排期合理" },
    { name: "创新性", score: 80, comment: "有一定差异" },
    { name: "风险完整性", score: 82, comment: "已列风险" },
  ],
  suggestions: ["补充权限设计"],
  mermaid: "flowchart TD\n  A[报名] --> B[统计]",
};

const IMAGE_INSIGHT = {
  summary: "活动报名小程序首页，包含活动列表与立即报名按钮",
  imageType: "ui",
  ocrText: ["社团活动", "立即报名", "剩余名额"],
  components: ["顶部搜索栏", "活动卡片", "报名按钮"],
  flows: ["进入首页", "选择活动", "点击报名", "填写信息"],
  designHints: ["突出剩余名额", "报名按钮固定在底部"],
  mermaid: "flowchart TD\n  IMG[参考图] --> S1[进入首页]\n  S1 --> S2[选择活动]",
  structured: true,
};

const DONE_DATA = {
  content: PLAN_CONTENT,
  analysis: ANALYSIS,
  sources: [SOURCE],
  tools: [],
  quality: QUALITY,
  diagram: QUALITY.mermaid,
  imageInsight: "图片类型：界面截图\n内容概述：活动报名小程序首页",
  imageAnalysis: IMAGE_INSIGHT,
  deep: true,
  usage: { promptTokens: 100, completionTokens: 80, totalTokens: 180 },
  latencyMs: 1234,
  warnings: [],
  provider: "qwen",
  model: "qwen-plus",
  fallbacks: 1,
  attempts: [
    {
      id: "deepseek",
      label: "DeepSeek",
      model: "deepseek-chat",
      ok: false,
      latencyMs: 12,
      error: "401 Unauthorized（AI_FAILOVER_DEMO=1 演示故障注入）",
    },
    { id: "qwen", label: "通义千问", model: "qwen-plus", ok: true, latencyMs: 800 },
  ],
};

async function login(page: Page) {
  await page.goto("/login");
  await page.locator("#login-username").fill("test");
  await page.locator("#login-password").fill("test1234");
  await page.getByRole("button", { name: "登录", exact: true }).click();
  await expect(page).toHaveURL(/\/home/, { timeout: 20_000 });
}

/** 拦截生成接口，返回固定 SSE，避免 E2E 依赖真实模型与网络 */
async function mockAgentStream(page: Page) {
  const events = [
    {
      type: "stage",
      stage: "analyze",
      status: "end",
      label: "需求解析",
      durationMs: 120,
    },
    { type: "analysis", analysis: ANALYSIS },
    { type: "image", insight: IMAGE_INSIGHT },
    { type: "sources", sources: [SOURCE] },
    { type: "token", delta: PLAN_CONTENT },
    { type: "provider", provider: "qwen", label: "通义千问", model: "qwen-plus", fallbacks: 1 },
    { type: "quality", quality: QUALITY },
    { type: "diagram", mermaid: QUALITY.mermaid },
    { type: "done", data: DONE_DATA },
  ];
  const body = events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join("");

  await page.route("**/api/agent/generate", async (route) => {
    await route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream; charset=utf-8" },
      body,
    });
  });
}

async function generatePlan(page: Page) {
  await mockAgentStream(page);
  await page.goto("/tool");
  await page.getByRole("button", { name: "填入示例" }).click();
  await page.getByRole("button", { name: "创新合成" }).click();
  await expect(page.getByText("E2E 验证内容", { exact: false }).first()).toBeVisible({
    timeout: 20_000,
  });
}

test.describe.configure({ mode: "serial" });

test("测试账号可以登录并进入首页", async ({ page, request }) => {
  await login(page);
  await expect(page.getByText("创意雏形合成助手", { exact: false }).first()).toBeVisible();
  // 首页目录可快速定位各内容区块并回到顶部
  const directory = page.getByRole("navigation", { name: "首页目录" });
  await expect(directory).toBeVisible();
  await directory.getByRole("link", { name: "今日灵感" }).click();
  await expect(page).toHaveURL(/#templates/);
  await expect(page.locator("#templates")).toBeInViewport();
  await directory.getByRole("link", { name: "社区精选" }).click();
  await expect(page).toHaveURL(/#community/);
  await expect(page.locator("#community")).toBeInViewport();
  await directory.getByRole("button", { name: "回到顶部" }).click();
  await expect
    .poll(async () => page.evaluate(() => window.scrollY))
    .toBeLessThan(80);

  // 首页轮播图包含「方案执行工作区」介绍卡片
  const carousel = page.getByRole("region", { name: "功能亮点轮播" });
  await carousel.getByRole("button", { name: "切换到第 3 张" }).click();
  await expect(
    carousel.getByRole("button", { name: "切换到第 3 张" })
  ).toHaveAttribute("aria-current", "true");
  await expect(
    carousel.getByText("方案执行工作区：让方案真正被执行、被检验")
  ).toBeVisible();
  await expect(carousel.locator('a[href="/execution"]')).toBeVisible();

  // 测试账号固定保存 4 个方案：工具 / 创业各两个，且各自公开一个、私有一个
  const plansResponse = await page.request.get("/api/plans");
  expect(plansResponse.ok()).toBe(true);
  const plansData = (await plansResponse.json()) as {
    plans?: { id: string; mode: string; visibility: string }[];
  };
  const fixedPlans = (plansData.plans ?? []).filter((plan) =>
    plan.id.startsWith("test-plan-")
  );
  const toolPlans = fixedPlans.filter((plan) => plan.mode === "tool");
  const businessPlans = fixedPlans.filter((plan) => plan.mode === "business");
  expect(toolPlans).toHaveLength(2);
  expect(businessPlans).toHaveLength(2);
  expect(toolPlans.filter((plan) => plan.visibility === "public")).toHaveLength(1);
  expect(toolPlans.filter((plan) => plan.visibility === "private")).toHaveLength(1);
  expect(businessPlans.filter((plan) => plan.visibility === "public")).toHaveLength(1);
  expect(businessPlans.filter((plan) => plan.visibility === "private")).toHaveLength(1);

  // 评测中心可正常访问，离线能力基准可展示
  await page.goto("/evaluation");
  await expect(page.getByRole("heading", { name: "评测中心" })).toBeVisible();
  await expect(page.getByText("RAG 检索评测").first()).toBeVisible();
  await expect(page.getByText("检索消融对比", { exact: false }).first()).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("tab", { name: "离线能力基准" }).click();
  await expect(page.getByText("安全策略评测")).toBeVisible({
    timeout: 15_000,
  });
  await expect(page.getByText("多模态解析评测")).toBeVisible();
  await expect(page.getByText("音视频素材评测")).toBeVisible();
  await expect(page.getByText("帧质量筛选准确率")).toBeVisible();
  await expect(page.getByText("Agent 决策评测")).toBeVisible();

  // 课程与导师空间：教师建课、导出过程评估报告、学生通过邀请码加入
  await page.goto("/courses");
  await expect(
    page.getByRole("heading", { name: "课程与导师空间" })
  ).toBeVisible();
  const courseName = `E2E 创新课程 ${Date.now().toString(36).slice(-5)}`;
  await page.getByLabel("课程名称").fill(courseName);
  await page.getByLabel("课程简介").fill("E2E 试点班级：验证过程评估闭环");
  await page.getByRole("button", { name: "创建课程", exact: true }).click();
  await expect(
    page.getByText("课程已创建，邀请码已生成", { exact: false })
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByRole("heading", { name: courseName })
  ).toBeVisible();

  const codeElement = page
    .locator("code")
    .filter({ hasText: /^[A-Z0-9]{6}$/ })
    .first();
  await expect(codeElement).toBeVisible();
  const inviteCode = (await codeElement.textContent())?.trim() ?? "";
  expect(inviteCode).toMatch(/^[A-Z0-9]{6}$/);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "导出过程评估报告" }).click(),
  ]);
  expect(download.suggestedFilename()).toContain(".md");
  await expect(
    page.getByText("过程评估报告已导出", { exact: false })
  ).toBeVisible();

  // 独立会话注册新学生并通过邀请码加入课程
  const username = `e2e${Date.now().toString(36).slice(-8)}`;
  const registerResponse = await request.post("/api/auth/register", {
    data: { username, password: "e2ePass1234" },
  });
  expect(registerResponse.ok()).toBe(true);
  const joinResponse = await request.post("/api/courses/join", {
    data: { inviteCode },
  });
  expect(joinResponse.ok()).toBe(true);
  const joinData = (await joinResponse.json()) as {
    joined?: boolean;
    course?: { id?: string };
  };
  expect(joinData.joined).toBe(true);

  // 教师刷新后可在课程详情中看到新加入成员
  await page.reload();
  await expect(page.getByText(courseName).first()).toBeVisible();
  await expect(
    page.getByText("成员 1 人", { exact: false }).first()
  ).toBeVisible({ timeout: 15_000 });

  // AI 不可用时导师简报降级为本地规则版
  await page.getByRole("button", { name: "生成 AI 导师简报" }).click();
  await expect(
    page.getByText("本地规则简报", { exact: false }).first()
  ).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText("建议行动").first()).toBeVisible();
});

test("支持明暗主题与中英文切换", async ({ page }) => {
  await login(page);
  const html = page.locator("html");
  await expect(html).not.toHaveClass(/dark/);

  // 切换深色主题并持久化
  await page.getByRole("button", { name: "切换到深色主题" }).click();
  await expect(html).toHaveClass(/dark/);
  await page.reload();
  await expect(html).toHaveClass(/dark/);

  // 切换英文并持久化
  await page.getByRole("button", { name: "切换到英文" }).click();
  await expect(html).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("link", { name: "Home", exact: true }).first()
  ).toBeVisible();
  await page.reload();
  await expect(html).toHaveAttribute("lang", "en");
  await expect(
    page.getByRole("button", { name: "Switch to Chinese" })
  ).toBeVisible();

  // 还原默认，避免影响后续用例
  await page.getByRole("button", { name: "Switch to light theme" }).click();
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Switch to Chinese" }).click();
  await expect(html).toHaveAttribute("lang", "zh-CN");
  await expect(
    page.getByRole("button", { name: "切换到英文" })
  ).toBeVisible();
});

test("首页轮播图支持切换并跳转到对应页面", async ({ page }) => {
  await login(page);
  const carousel = page.getByRole("region", { name: "功能亮点轮播" });
  await expect(carousel).toBeVisible();
  await expect(
    carousel.getByRole("button", { name: "切换到第 1 张" })
  ).toHaveAttribute("aria-current", "true");

  await carousel.getByRole("button", { name: "下一张" }).click();
  await expect(
    carousel.getByRole("button", { name: "切换到第 2 张" })
  ).toHaveAttribute("aria-current", "true");

  await carousel
    .locator('a[href="/business"]')
    .click({ position: { x: 80, y: 80 } });
  await expect(page).toHaveURL(/\/business/, { timeout: 15_000 });
});

test("首页轮播图可介绍并唤起点子悬浮助手", async ({ page }) => {
  await login(page);

  // 首次进入：悬浮球位于页面显眼位置并展示引导气泡
  await expect(
    page.getByText("嗨，我是点子，有问题随时问我～")
  ).toBeVisible();
  const ball = page.getByRole("button", { name: "打开点子（可拖动）" });
  const box = await ball.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  if (box && viewport) {
    expect(box.y).toBeLessThan(viewport.height * 0.6);
  }

  // 切换到第 6 张助手介绍卡片并点击唤起对话面板
  const carousel = page.getByRole("region", { name: "功能亮点轮播" });
  await carousel.getByRole("button", { name: "切换到第 6 张" }).click();
  await expect(
    carousel.getByRole("button", { name: "切换到第 6 张" })
  ).toHaveAttribute("aria-current", "true");
  await carousel
    .locator('a[href="/home#assistant"]')
    .click({ position: { x: 80, y: 80 } });

  await expect(
    page.getByPlaceholder("问项目问题，上传图片，或选中页面文字问我")
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "关闭点子（可拖动）" })
  ).toBeVisible();
  await expect(
    page.getByText("嗨，我是点子，有问题随时问我～")
  ).toHaveCount(0);
});

test("首页灵感模板可一键套用并填入工作台", async ({ page }) => {
  await login(page);
  const templates = page.locator("#templates");
  await expect(templates).toBeVisible();
  await templates
    .getByRole("link", { name: /AI 简历优化助手/ })
    .click();
  await expect(page).toHaveURL(/\/tool/, { timeout: 15_000 });
  await expect(page.locator("#tool-pain")).toHaveValue(
    /投递简历总是石沉大海/,
    { timeout: 10_000 }
  );
  await expect(page.getByText("已载入灵感模板", { exact: false })).toBeVisible();
});

test("工具创新与创业创新页都内嵌 API Key 面板", async ({ page }) => {
  await login(page);
  for (const path of ["/tool", "/business"]) {
    await page.goto(path);
    await expect(page.getByText("使用自己的 AI Key", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("可选 · 展开配置", { exact: false }).first()).toBeVisible();
  }
});

test("生成流程可流式渲染方案与模型调用链路", async ({ page }) => {
  await login(page);
  await generatePlan(page);

  await expect(page.getByText(/模型调用链路/)).toBeVisible();
  await expect(page.getByText("401 Unauthorized", { exact: false })).toBeVisible();
  await expect(
    page.getByText("内容可信度", { exact: false }).first()
  ).toBeVisible();
  await page.getByRole("button", { name: "查看依据" }).click();
  await expect(
    page.getByText("引用校验", { exact: false }).first()
  ).toBeVisible();

  // 多模态理解卡片与语音输入入口
  await expect(
    page.getByText("多模态理解结果", { exact: false }).first()
  ).toBeVisible();
  await expect(page.getByText("图中文字（OCR）").first()).toBeVisible();
  await expect(page.getByText("立即报名").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "语音输入：痛点描述" })
  ).toBeVisible();
});

test("个人主页支持更换头像与昵称", async ({ page }) => {
  await login(page);
  await page.goto("/profile");

  // 修改昵称
  await page.getByRole("button", { name: "编辑昵称" }).click();
  await page.getByLabel("昵称输入框").fill("E2E 昵称");
  await page.getByRole("button", { name: "保存昵称" }).click();
  await expect(page.getByRole("button", { name: "编辑昵称" })).toContainText(
    "E2E 昵称"
  );

  // 本地上传头像（1x1 PNG）
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64"
  );
  await page
    .getByLabel("选择头像图片")
    .setInputFiles({ name: "avatar.png", mimeType: "image/png", buffer: png });
  // 先进入裁剪编辑弹窗，调整后再确认上传
  await expect(page.getByText("编辑头像")).toBeVisible();
  await expect(page.getByLabel("头像裁剪预览")).toBeVisible();
  await page.getByRole("button", { name: "向右旋转" }).click();
  await page.getByRole("button", { name: "确认使用" }).click();
  await expect(page.getByText("编辑头像")).toHaveCount(0);
  await expect(page.getByAltText("E2E 昵称 的头像").first()).toBeVisible({
    timeout: 15_000,
  });

  // 刷新后昵称与头像仍然保留
  await page.reload();
  await expect(page.getByRole("button", { name: "编辑昵称" })).toContainText(
    "E2E 昵称"
  );
  await expect(page.getByAltText("E2E 昵称 的头像").first()).toBeVisible();

  // 清理：恢复默认昵称与文字头像，避免影响其它用例
  await page.getByRole("button", { name: "移除头像" }).click();
  await expect(page.getByRole("button", { name: "移除头像" })).toHaveCount(0);
  await page.getByRole("button", { name: "编辑昵称" }).click();
  await page.getByLabel("昵称输入框").fill("");
  await page.getByRole("button", { name: "保存昵称" }).click();
  await expect(page.getByRole("button", { name: "编辑昵称" })).toContainText(
    "点击设置昵称"
  );
});

test("生成的方案会保存并可在详情页查看", async ({ page }) => {
  await login(page);
  await generatePlan(page);

  // 等待生成完成后触发的异步保存请求落库
  let planId = "";
  await expect
    .poll(
      async () => {
        const response = await page.request.get("/api/plans");
        if (!response.ok()) return false;
        const data = (await response.json()) as {
          plans?: { id: string; content: string }[];
        };
        const plan = data.plans?.find((item) => item.content.includes("E2E 验证内容"));
        planId = plan?.id ?? "";
        return Boolean(planId);
      },
      { timeout: 20_000 }
    )
    .toBe(true);

  await page.goto(`/plans/${planId}`);
  await expect(
    page.getByText("内容可信度", { exact: false }).first()
  ).toBeVisible();
  await expect(page.getByText("知识库检索依据")).toBeVisible();
  await expect(page.getByText("这是 E2E 验证内容", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("引用校验", { exact: false }).first()).toBeVisible();
});

test("个人主页载入历史方案继续迭代并完成执行工作区打卡", async ({ page }) => {
  await login(page);
  await generatePlan(page);

  let planId = "";
  await expect
    .poll(
      async () => {
        const response = await page.request.get("/api/plans?mode=tool");
        if (!response.ok()) return false;
        const data = (await response.json()) as {
          plans?: { id: string; content: string }[];
        };
        const plan = data.plans?.find((item) =>
          item.content.includes("E2E 验证内容")
        );
        planId = plan?.id ?? "";
        return Boolean(planId);
      },
      { timeout: 20_000 }
    )
    .toBe(true);

  // 个人主页点击方案预览打开详情弹窗
  await page.goto("/profile");
  await page
    .locator("button", { hasText: "E2E 验证内容" })
    .first()
    .click();
  await expect(
    page.getByRole("link", { name: "继续迭代此方案" })
  ).toBeVisible();
  await page.getByRole("link", { name: "继续迭代此方案" }).click();
  await expect(page).toHaveURL(new RegExp(`/tool\\?plan=${planId}`), {
    timeout: 15_000,
  });
  await expect(
    page.getByText("已载入历史方案", { exact: false })
  ).toBeVisible();
  await expect(page.locator("#tool-pain")).not.toHaveValue("");
  await expect(
    page.getByText("这是 E2E 验证内容", { exact: false }).first()
  ).toBeVisible();

  // 修改痛点并补充需求，触发迭代并回写方案
  await page.locator("#tool-pain").fill("E2E 迭代后的新痛点");
  await page
    .getByPlaceholder("补充需求，迭代优化当前方案...")
    .fill("增加会员积分体系");
  await mockAgentStream(page);
  await page.getByRole("button", { name: "发送" }).click();
  await expect(
    page.getByText("方案迭代完成", { exact: false })
  ).toBeVisible({ timeout: 20_000 });

  await expect
    .poll(
      async () => {
        const response = await page.request.get("/api/plans?mode=tool");
        if (!response.ok()) return false;
        const data = (await response.json()) as {
          plans?: { id: string; painPoint: string }[];
        };
        const plan = data.plans?.find((item) => item.id === planId);
        return plan?.painPoint === "E2E 迭代后的新痛点";
      },
      { timeout: 15_000 }
    )
    .toBe(true);

  // 进入关联方案的执行工作区
  await page.goto(`/execution?plan=${planId}`);
  await expect(
    page.getByRole("heading", { name: "方案执行工作区" })
  ).toBeVisible();
  await page
    .getByRole("button", { name: "创建执行工作区", exact: true })
    .click();
  await expect(page.getByText("还没有执行任务")).toBeVisible({
    timeout: 15_000,
  });

  // AI 拆解任务（无真实模型时自动降级为按方案结构生成）
  await page.getByRole("button", { name: "AI 拆解任务" }).click();
  await expect(
    page.getByRole("button", { name: "打卡提交" }).first()
  ).toBeVisible({ timeout: 15_000 });

  // 每个任务包含详细教程、步骤与匹配的内置资料
  await expect(
    page.getByText("任务教程与配套资料").first()
  ).toBeVisible();
  await expect(page.getByText("配套资料", { exact: true }).first()).toBeVisible();
  await expect(
    page.locator('a[href^="/execution-library/"]').first()
  ).toBeVisible();

  // 打卡提交并由检验引擎给出评分
  await page.getByRole("button", { name: "打卡提交" }).first().click();
  await page
    .getByLabel("执行成果说明")
    .fill("已完成报名表单开发并通过测试，支持 3 种字段配置与名单导出，测试截图见文档链接。");
  await page.getByLabel("成果链接").fill("https://example.com/result");
  await page.getByRole("button", { name: "提交打卡并检验" }).click();
  await expect(page.getByText("得分", { exact: false }).first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(
    page.getByText("本地规则校验", { exact: true }).first()
  ).toBeVisible();

  // 工作区资料库：查看内置资料（含 PDF / 文档 / 图片 / 链接）
  await page.getByRole("tab", { name: /工作区资料库/ }).click();
  await expect(page.getByText("内置资料").first()).toBeVisible();
  await expect(page.getByText("任务执行与验收检查表")).toBeVisible();
  await expect(page.getByText("需求说明（PRD）模板")).toBeVisible();

  // 切换到「我的资料」，添加链接资料并上传文件
  await page.getByRole("button", { name: /我的资料/ }).click();
  await page.getByLabel("资料标题").fill("E2E 学习资料");
  await page.getByLabel("资料链接").fill("https://example.com/guide");
  await page
    .getByLabel("资料说明或学习笔记")
    .fill("执行任务所需的学习资料与参考资源");
  await page.getByRole("button", { name: "保存到资料库" }).click();
  await expect(page.getByText("E2E 学习资料")).toBeVisible({
    timeout: 15_000,
  });
  await expect(
    page.getByRole("link", { name: /打开链接/ }).first()
  ).toHaveAttribute("href", "https://example.com/guide");

  await page.getByLabel("选择要上传的资料文件").setInputFiles({
    name: "e2e-upload.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("执行工作区学习笔记内容，包含任务执行步骤与参考资料。"),
  });
  await page.getByLabel("文件标题").fill("E2E 上传文档");
  await page.getByRole("button", { name: "上传文件到资料库" }).click();
  await expect(page.getByText("E2E 上传文档")).toBeVisible({
    timeout: 15_000,
  });

  // 刷新后任务打卡与内置 / 用户资料仍然保留
  await page.reload();
  await expect(
    page.getByRole("button", { name: "更新打卡" }).first()
  ).toBeVisible({ timeout: 15_000 });
  await page.getByRole("tab", { name: /工作区资料库/ }).click();
  await expect(page.getByRole("button", { name: /内置资料/ }).first()).toBeVisible();
  await page.getByRole("button", { name: /我的资料/ }).click();
  await expect(page.getByText("E2E 学习资料")).toBeVisible();
  await expect(page.getByText("E2E 上传文档")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /打开文件/ }).first()
  ).toHaveAttribute("href", /\/api\/resources\/.+\/file/);
});

