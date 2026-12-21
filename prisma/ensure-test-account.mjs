/**
 * 独立确保永久测试账号存在
 * 运行方式：node prisma/ensure-test-account.mjs
 */
import { PrismaClient } from "@prisma/client";
import { TEST_ACCOUNT, ensureTestAccount } from "./test-account.mjs";

const prisma = new PrismaClient();

async function main() {
  const result = await ensureTestAccount(prisma);
  console.log(
    `[test-account] 账号${result.created ? "已创建" : "已存在"}：${TEST_ACCOUNT.username} / ${TEST_ACCOUNT.password}；固定方案 ${result.planCount} 个（工具公开 / 工具私有 / 创业公开 / 创业私有）`
  );
}

main()
  .catch((error) => {
    console.error("[test-account] 初始化失败：", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
