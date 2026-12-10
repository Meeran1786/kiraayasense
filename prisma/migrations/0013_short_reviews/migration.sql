-- Short reviews: overall stars + one comment, with proof and detail ratings
-- optional. See app/how-we-count-reviews for how they are scored.
ALTER TYPE "PointKind" ADD VALUE 'UNVERIFIED_REVIEW';
ALTER TYPE "PointKind" ADD VALUE 'REVIEW_DETAILS';

ALTER TABLE "reviews" ADD COLUMN "overallStars" INTEGER,
ADD COLUMN "comment" TEXT,
ADD COLUMN "detailsAddedAt" TIMESTAMP(3),
ADD COLUMN "proofNudgedAt" TIMESTAMP(3),
ALTER COLUMN "relationship" DROP NOT NULL,
ALTER COLUMN "questionSetId" DROP NOT NULL;

ALTER TABLE "reviews" ADD CONSTRAINT "overall_stars_range" CHECK ("overallStars" IS NULL OR "overallStars" BETWEEN 1 AND 5);
ALTER TABLE "reviews" ADD CONSTRAINT "comment_max_length" CHECK ("comment" IS NULL OR char_length("comment") <= 2000);

-- The optional "does well" / "to fix" lines aren't tied to a rated question
-- and can be short.
ALTER TABLE "review_reasons" ALTER COLUMN "questionKey" DROP NOT NULL;
ALTER TABLE "review_reasons" DROP CONSTRAINT "reason_min_length";
ALTER TABLE "review_reasons" ADD CONSTRAINT "reason_min_length" CHECK (char_length("text") >= 3);
