FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY migrations ./migrations
COPY seed ./seed
COPY src ./src
COPY tests/smoke ./tests/smoke
COPY openapi.yaml ./openapi.yaml
EXPOSE 3000
CMD ["sh", "-c", "npm run migrate && node src/server.js"]
