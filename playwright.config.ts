import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;

/**
 * Playwright E2E 配置
 *
 * 使用独立的 SQLite 文件与测试账号，避免污染开发数据；
 * webServer 会先同步表结构并确保 test/test1234 账号存在，再启动生产构建。
 * 运行前需执行 pnpm build（CI 中由 e2e job 完成）。
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { outputFolder: "playwright-report", open: "never" }],
  ],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "on-first-retry",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `pnpm exec prisma db push --skip-generate && pnpm db:ensure-test-account && pnpm exec next start -p ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL: "file:./e2e.db",
      JWT_SECRET: "e2e-secret-for-testing-only",
      DEEPSEEK_API_KEY: "e2e-dummy-key",
      AI_FAILOVER_DEMO: "1",
      SEED_DEMO_DATA: "false",
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
