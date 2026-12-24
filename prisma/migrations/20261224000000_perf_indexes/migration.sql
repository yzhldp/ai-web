-- 性能优化：首页社区精选与个人主页方案列表热点查询索引
-- CreateIndex
CREATE INDEX "ProjectPlan_visibility_updatedAt_idx" ON "ProjectPlan"("visibility", "updatedAt");

-- CreateIndex
CREATE INDEX "ProjectPlan_userId_updatedAt_idx" ON "ProjectPlan"("userId", "updatedAt");
