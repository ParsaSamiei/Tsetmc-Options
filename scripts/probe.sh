#!/usr/bin/env bash
# Polite TSETMC probes for Step 1. Sequential, ≥1.2s between requests.
# Usage: ./scripts/probe.sh
set -euo pipefail

BASE="${TSETMC_BASE_URL:-https://cdn.tsetmc.com}"
HDR=(
  -H "User-Agent: Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
  -H "Accept: application/json, text/plain, */*"
  -H "Accept-Language: fa-IR,fa;q=0.9,en-US;q=0.8,en;q=0.7"
  -H "Referer: https://main.tsetmc.com/"
)

get() {
  local label="$1" url="$2"
  echo "=== ${label} ==="
  echo "GET ${url}"
  local code
  code=$(curl -sS "${HDR[@]}" --max-time 40 -o /tmp/tsetmc-probe.json -w "%{http_code}|%{content_type}|%{size_download}" "$url")
  echo "meta: ${code}"
  python3 - <<'PY'
from pathlib import Path
p = Path("/tmp/tsetmc-probe.json")
data = p.read_bytes()
print("head:", data[:180])
if data[:15].lower().find(b"<html") != -1:
    raise SystemExit("non-JSON HTML — stop")
PY
  sleep 1.2
}

ZHAROM=637801642303120
get "ticks" "${BASE}/api/Trade/GetTradeHistory/${ZHAROM}/20261017/false"
get "empty ticks" "${BASE}/api/Trade/GetTradeHistory/${ZHAROM}/20261003/false"
get "info" "${BASE}/api/Instrument/GetInstrumentInfo/${ZHAROM}"
get "daily list" "${BASE}/api/ClosingPrice/GetClosingPriceDailyList/${ZHAROM}/0"
get "day instruments" "${BASE}/api/ClosingPrice/GetInstrmentsHistoryInDay/20261017"
get "option watch" "${BASE}/api/Instrument/GetInstrumentOptionMarketWatch/1"
