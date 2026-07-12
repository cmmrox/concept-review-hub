-- Add review-specific page configuration while preserving ingestion metadata.
ALTER TABLE "ConceptPage"
ADD COLUMN "isReviewEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "isGeneratedReviewIndex" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ConceptVersion"
ADD COLUMN "pageConfigRevision" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Only ingestion-generated review indexes are entry pages with this reserved path.
UPDATE "ConceptPage"
SET "isGeneratedReviewIndex" = true
WHERE "path" = 'review-index.html' AND "isEntry" = true;

ALTER TABLE "ShareLink" ADD COLUMN "versionId" TEXT;

UPDATE "ShareLink" AS share
SET "versionId" = (
  SELECT candidate."id"
  FROM "ConceptVersion" AS candidate
  WHERE candidate."conceptId" = share."conceptId"
  ORDER BY candidate."isCurrent" DESC, candidate."versionNumber" DESC
  LIMIT 1
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "ShareLink" WHERE "versionId" IS NULL) THEN
    RAISE EXCEPTION 'Cannot backfill ShareLink.versionId because a shared concept has no version';
  END IF;
END $$;

ALTER TABLE "ShareLink" ALTER COLUMN "versionId" SET NOT NULL;

CREATE INDEX "ShareLink_versionId_revokedAt_idx" ON "ShareLink"("versionId", "revokedAt");

ALTER TABLE "ShareLink"
ADD CONSTRAINT "ShareLink_versionId_fkey"
FOREIGN KEY ("versionId") REFERENCES "ConceptVersion"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
