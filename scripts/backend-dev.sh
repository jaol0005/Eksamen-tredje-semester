#!/bin/sh
# Kører en kommando i backend/ i en Node-container på compose-netværket (kræver ikke Node på maskinen).
# Eksempel: ./scripts/backend-dev.sh npm test
cd "$(dirname "$0")/.." || exit 1
exec docker run --rm -e NO_COLOR=1 -e CI=1 \
  --network madkastellet_default \
  -v "$PWD/backend":/app -v "$PWD/data/kassedata":/data/kassedata:ro \
  -w /app \
  -e TEST_DATABASE_URL=postgres://madkastellet:madkastellet@db:5432/madkastellet_test \
  node:22-bookworm-slim "$@"
