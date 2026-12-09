#!/bin/sh
# Køres af postgres-imaget første gang, volumet oprettes (/docker-entrypoint-initdb.d).
# - tableau_reader: må kun læse; rettigheder til skemaet reporting gives i migration 005 (FR-032, R10).
# - madkastellet_test: separat database til de automatiske tests (R12).
set -e

if [ -z "$TABLEAU_READER_PASSWORD" ]; then
  echo "TABLEAU_READER_PASSWORD mangler i .env" >&2
  exit 1
fi

psql -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" \
  -v tableau_pw="$TABLEAU_READER_PASSWORD" \
  -v app_db="$POSTGRES_DB" <<'SQL'
CREATE ROLE tableau_reader LOGIN PASSWORD :'tableau_pw';
ALTER ROLE tableau_reader SET default_transaction_read_only = on;
REVOKE ALL ON SCHEMA public FROM tableau_reader;
GRANT CONNECT ON DATABASE :"app_db" TO tableau_reader;

CREATE DATABASE madkastellet_test;
SQL

echo "Rollen tableau_reader og databasen madkastellet_test er oprettet."
