#!/usr/bin/env bash
# Burn Cash — first-time local setup
# Run from the project root: bash setup.sh

set -e

echo "🔥 Burn Cash setup"
echo ""

# 1. Install dependencies
echo "→ Installing dependencies…"
npm install

# 2. Try to create Cloudflare resources (requires wrangler login)
echo ""
echo "→ Creating Cloudflare D1 database…"
D1_OUT=$(npx wrangler d1 create burn-cash-db 2>&1) || true
echo "$D1_OUT"

D1_ID=$(echo "$D1_OUT" | grep -oE '"database_id":\s*"[^"]+"' | grep -oE '[0-9a-f-]{36}' | head -1)
if [ -n "$D1_ID" ]; then
  sed -i.bak "s/placeholder-replace-after-wrangler-d1-create/$D1_ID/" wrangler.toml
  rm -f wrangler.toml.bak
  echo "   ✓ D1 ID written to wrangler.toml: $D1_ID"
else
  echo "   ⚠ Could not auto-detect D1 ID — paste it into wrangler.toml manually"
fi

echo ""
echo "→ Creating Cloudflare KV namespace…"
KV_OUT=$(npx wrangler kv namespace create SESSIONS 2>&1) || true
echo "$KV_OUT"

KV_ID=$(echo "$KV_OUT" | grep -oE '"id":\s*"[^"]+"' | grep -oE '[0-9a-f]{32}' | head -1)
if [ -n "$KV_ID" ]; then
  sed -i.bak "s/placeholder-replace-after-wrangler-kv-namespace-create/$KV_ID/" wrangler.toml
  rm -f wrangler.toml.bak
  echo "   ✓ KV ID written to wrangler.toml: $KV_ID"
else
  echo "   ⚠ Could not auto-detect KV ID — paste it into wrangler.toml manually"
fi

# 3. Apply local migration
echo ""
echo "→ Applying DB schema locally…"
npx wrangler d1 execute burn-cash-db --local --file=./migrations/0001_init.sql
echo "   ✓ Schema applied"

# 4. Done
echo ""
echo "✅ Setup complete. Start the dev server with:"
echo "   npm run dev"
echo ""
echo "   Then open http://localhost:4321"
