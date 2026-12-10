-- One-time "write reviews / own a business" question after the first sign-in.
ALTER TABLE "users" ADD COLUMN "startMode" TEXT;

-- Everyone who already has an account is never asked: people who own or
-- have claimed a listing start as "business", everyone else as "customer".
UPDATE "users" u SET "startMode" = CASE
  WHEN EXISTS (SELECT 1 FROM "properties" p WHERE p."claimedByUserId" = u."id")
    OR EXISTS (SELECT 1 FROM "business_claims" c WHERE c."userId" = u."id")
  THEN 'business'
  ELSE 'customer'
END
WHERE u."startMode" IS NULL;
