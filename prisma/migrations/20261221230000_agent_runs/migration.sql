-- CreateTable
CREATE TABLE "AgentRun" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "action" TEXT NOT NULL DEFAULT 'generate',
    "inputPreview" TEXT NOT NULL DEFAULT '',
    "inputChars" INTEGER NOT NULL DEFAULT 0,
    "decision" TEXT,
    "analysis" TEXT,
    "sourcesCount" INTEGER NOT NULL DEFAULT 0,
    "tools" TEXT,
    "qualityBefore" TEXT,
    "qualityAfter" TEXT,
    "revision" TEXT,
    "draftContent" TEXT,
    "finalContent" TEXT NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "fallbacks" INTEGER NOT NULL DEFAULT 0,
    "latencyMs" INTEGER NOT NULL DEFAULT 0,
    "totalTokens" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgentRun_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "AgentRun_userId_createdAt_idx" ON "AgentRun"("userId", "createdAt");
