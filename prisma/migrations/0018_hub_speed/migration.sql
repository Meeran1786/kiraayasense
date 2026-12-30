-- Category pages for a city (/housing-stays/pg/hyderabad) read every listing in
-- the city to find those of one category. This index goes straight to them. It
-- also covers what the index on status and category did.
CREATE INDEX "properties_status_categoryId_state_district_idx" ON "properties"("status", "categoryId", "state", "district");
DROP INDEX "properties_status_categoryId_idx";
ANALYZE "properties";
