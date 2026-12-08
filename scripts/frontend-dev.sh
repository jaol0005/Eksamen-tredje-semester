#!/bin/sh
# Kører en kommando i frontend/ i en Node-container (kræver ikke Node på maskinen).
# Eksempel: ./scripts/frontend-dev.sh npx expo export -p web
cd "$(dirname "$0")/.." || exit 1
exec docker run --rm -e CI=1 -e NO_COLOR=1 -e EXPO_NO_TELEMETRY=1 -v "$PWD/frontend":/app -w /app node:22-bookworm-slim "$@"
