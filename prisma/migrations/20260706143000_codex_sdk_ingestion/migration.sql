ALTER TABLE "AiIngestionRun"
ADD COLUMN "provider" TEXT,
ADD COLUMN "codexThreadId" TEXT,
ADD COLUMN "promptVersion" TEXT,
ADD COLUMN "usedFallback" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "llmError" JSONB,
ADD COLUMN "llmStartedAt" TIMESTAMP(3),
ADD COLUMN "llmCompletedAt" TIMESTAMP(3);
