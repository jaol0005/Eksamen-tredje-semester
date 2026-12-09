#!/bin/sh
# Opstart af API'et: migrationer → seed (når SEED_ON_START=true) → server (C10).
# Med argumenter (fx `docker compose run --rm api npm test`) køres kommandoen i stedet.
set -e

if [ "$#" -gt 0 ]; then
  exec "$@"
fi

# node-pg-migrate læser DATABASE_URL. Den bygges af de samme variabler som config.js,
# og brugernavn og adgangskode URL-kodes, så specialtegn virker.
DATABASE_URL="$(node -e '
  const e = process.env;
  const u = encodeURIComponent(e.POSTGRES_USER ?? "");
  const p = encodeURIComponent(e.POSTGRES_PASSWORD ?? "");
  process.stdout.write(`postgres://${u}:${p}@${e.DB_HOST ?? "db"}:${e.DB_PORT ?? "5432"}/${e.POSTGRES_DB ?? ""}`);
')"
export DATABASE_URL

echo "Kører migrationer …"
npx node-pg-migrate up --migrations-dir migrations

if [ "$SEED_ON_START" = "true" ]; then
  echo "Indlæser seed-data …"
  node seed/index.js
fi

echo "Starter API'et …"
exec node src/server.js
