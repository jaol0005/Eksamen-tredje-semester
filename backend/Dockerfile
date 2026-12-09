# API'et (Express) – bygges fra repoets rod, så kernekontrakten kan kopieres med (C8, C10).
# docker compose: build: { context: ., dockerfile: backend/Dockerfile }
FROM node:22-alpine

WORKDIR /app
# Brugeren node ejer /app, så vitest og exports kan skrive, uden at containeren kører som root.
RUN chown node:node /app
USER node

# devDependencies installeres også, så testene kan køre i containeren:
# docker compose run --rm api npm test
COPY --chown=node:node backend/package.json backend/package-lock.json ./
RUN npm ci && npm cache clean --force

COPY --chown=node:node backend/ ./
# Kernekontrakten bruges af scripts/check-contract.js (npm run check:contract).
COPY --chown=node:node .specify/memory/contracts/openapi-core.yaml ./contracts/openapi-core.yaml

RUN chmod +x docker-entrypoint.sh && mkdir -p /app/exports

EXPOSE 3000

ENTRYPOINT ["./docker-entrypoint.sh"]
