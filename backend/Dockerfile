# API: Node.js 22 + Express. Testafhængighederne er med, så testene kan køres i containeren:
#   docker compose run --rm api npm test
FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --include=dev && npm cache clean --force
COPY . .
USER node
EXPOSE 3000
CMD ["node", "src/server.js"]
