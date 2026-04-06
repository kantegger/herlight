#!/bin/sh
set -e

echo "🔦 HerLight Server Starting..."

# Push database schema (idempotent — creates/updates tables)
echo "→ Pushing database schema..."
npx prisma db push --skip-generate --accept-data-loss 2>&1 || {
  echo "⚠️  Schema push failed. Retrying in 3s (database may still be starting)..."
  sleep 3
  npx prisma db push --skip-generate --accept-data-loss
}

# PostGIS extension (needed for geo queries)
echo "→ Ensuring PostGIS extension..."
npx prisma db execute --stdin <<'SQL'
CREATE EXTENSION IF NOT EXISTS postgis;
SQL

# Run seed (uses upsert — safe to run multiple times)
echo "→ Running seed..."
npx tsx prisma/seed.ts || echo "⚠️  Seed skipped (tsx not available in production — pre-seed your database)"

# Start the server
echo "→ Starting server..."
exec node dist/index.js
