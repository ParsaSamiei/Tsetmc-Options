-- Query-level timing statistics for diagnosing slow endpoints. The library is loaded by the
-- postgres command flags in docker-compose.yml; the extension only exposes the views.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;