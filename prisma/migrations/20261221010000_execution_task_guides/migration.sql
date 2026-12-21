-- AlterTable
ALTER TABLE "ExecutionTask" ADD COLUMN "tutorial" TEXT NOT NULL DEFAULT '';
ALTER TABLE "ExecutionTask" ADD COLUMN "steps" TEXT NOT NULL DEFAULT '[]';
ALTER TABLE "ExecutionTask" ADD COLUMN "materialRefs" TEXT NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "ExecutionMaterial" ADD COLUMN "resourceId" TEXT;

-- CreateIndex
CREATE INDEX "ExecutionMaterial_resourceId_idx" ON "ExecutionMaterial"("resourceId");
