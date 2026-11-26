-- Supports the date-scoped quality run (--from / --to): every aggregate, the gap
-- list and the gap total filter QualityReport by trading date before grouping.
CREATE INDEX "QualityReport_date_idx" ON "public"."QualityReport"("date");
