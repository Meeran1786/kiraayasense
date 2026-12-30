-- Search reads listings in name or date order and stops at 60, and counts a
-- city's localities from the index alone, instead of reading every listing.
CREATE INDEX "properties_status_name_idx" ON "properties"("status", "name");
CREATE INDEX "properties_status_createdAt_idx" ON "properties"("status", "createdAt");
CREATE INDEX "properties_status_state_district_localityId_idx" ON "properties"("status", "state", "district", "localityId");
CREATE INDEX "properties_status_state_district_name_idx" ON "properties"("status", "state", "district", "name");
DROP INDEX "properties_status_state_district_idx";
CREATE INDEX "properties_pincode_trgm" ON "properties" USING GIN ("pincode" gin_trgm_ops);

-- Fresh statistics, so Postgres picks the new indexes at once.
ANALYZE "properties";
ANALYZE "localities";
