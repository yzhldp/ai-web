-- CreateTable
CREATE TABLE "ExecutionWorkspace" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'tool',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExecutionWorkspace_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ExecutionWorkspace_planId_fkey" FOREIGN KEY ("planId") REFERENCES "ProjectPlan" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExecutionTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "phase" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'todo',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExecutionTask_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ExecutionWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExecutionCheckin" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "taskId" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "evidenceUrl" TEXT,
    "score" INTEGER NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "summary" TEXT NOT NULL,
    "strengths" TEXT NOT NULL DEFAULT '[]',
    "suggestions" TEXT NOT NULL DEFAULT '[]',
    "source" TEXT NOT NULL DEFAULT 'ai',
    "provider" TEXT,
    "model" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExecutionCheckin_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "ExecutionTask" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ExecutionMaterial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "workspaceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'learning',
    "url" TEXT,
    "content" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ExecutionMaterial_workspaceId_fkey" FOREIGN KEY ("workspaceId") REFERENCES "ExecutionWorkspace" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ExecutionWorkspace_planId_key" ON "ExecutionWorkspace"("planId");

-- CreateIndex
CREATE INDEX "ExecutionWorkspace_userId_updatedAt_idx" ON "ExecutionWorkspace"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "ExecutionTask_workspaceId_sortOrder_idx" ON "ExecutionTask"("workspaceId", "sortOrder");

-- CreateIndex
CREATE INDEX "ExecutionCheckin_taskId_createdAt_idx" ON "ExecutionCheckin"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "ExecutionMaterial_workspaceId_createdAt_idx" ON "ExecutionMaterial"("workspaceId", "createdAt");
