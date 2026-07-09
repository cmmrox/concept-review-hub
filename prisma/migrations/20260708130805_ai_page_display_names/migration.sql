-- AlterTable
ALTER TABLE "Concept" ADD COLUMN     "aiSummary" TEXT,
ADD COLUMN     "indexTheme" JSONB;

-- AlterTable
ALTER TABLE "ConceptPage" ADD COLUMN     "displayName" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "summary" TEXT;

-- AlterTable
ALTER TABLE "ConceptVersion" ADD COLUMN     "aiSummary" TEXT,
ADD COLUMN     "indexTheme" JSONB;
