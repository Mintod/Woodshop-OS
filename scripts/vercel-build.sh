#!/usr/bin/env bash
# Vercel runs this instead of `npm run build` (see "vercel-build" in package.json).
# It applies database migrations and seeds the first admin before building,
# so nothing has to be run by hand from a computer.
set -euo pipefail

# Neon's Vercel integration provides a pooled DATABASE_URL and a direct
# DATABASE_URL_UNPOOLED. Migrations should use the direct connection.
MIGRATE_URL="${DATABASE_URL_UNPOOLED:-${POSTGRES_URL_NON_POOLING:-$DATABASE_URL}}"

npx prisma generate
DATABASE_URL="$MIGRATE_URL" npx prisma migrate deploy
# The seed does nothing if a company already exists. Set SEED_DEMO=0 to seed only the admin.
DATABASE_URL="$MIGRATE_URL" npx tsx prisma/seed.ts
npx next build
