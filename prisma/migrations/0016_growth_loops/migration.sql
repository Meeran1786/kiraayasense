-- Growth loops: referral review bonuses, follows, saved comparisons, owner tool counters.
-- CreateEnum
CREATE TYPE "FollowKind" AS ENUM ('BUSINESS', 'CITY', 'LOCALITY');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "PointKind" ADD VALUE 'REFERRAL_REVIEW';
ALTER TYPE "PointKind" ADD VALUE 'REFERRED_REVIEW';
ALTER TYPE "PointKind" ADD VALUE 'REFERRAL_MILESTONE';

-- CreateTable
CREATE TABLE "follows" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "FollowKind" NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "path" TEXT NOT NULL,
    "propertyId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "follows_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "saved_comparisons" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "propertyIds" UUID[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "saved_comparisons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "owner_tool_stats" (
    "propertyId" UUID NOT NULL,
    "day" DATE NOT NULL,
    "kind" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "owner_tool_stats_pkey" PRIMARY KEY ("propertyId","day","kind")
);

-- CreateIndex
CREATE INDEX "follows_key_idx" ON "follows"("key");

-- CreateIndex
CREATE UNIQUE INDEX "follows_userId_key_key" ON "follows"("userId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "saved_comparisons_userId_key_key" ON "saved_comparisons"("userId", "key");

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "follows" ADD CONSTRAINT "follows_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "saved_comparisons" ADD CONSTRAINT "saved_comparisons_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "owner_tool_stats" ADD CONSTRAINT "owner_tool_stats_propertyId_fkey" FOREIGN KEY ("propertyId") REFERENCES "properties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

