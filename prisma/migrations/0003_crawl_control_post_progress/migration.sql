-- AlterTable: live progress of the offline post-processing pass (clean + candles).
-- Nullable with no default: a metadata-only change, safe against a running worker.
ALTER TABLE "public"."CrawlControl" ADD COLUMN "postProgress" JSONB;