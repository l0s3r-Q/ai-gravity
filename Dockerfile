FROM node:24-bookworm-slim

WORKDIR /app

# Install dependencies first for better layer caching
COPY package.json package-lock.json ./
COPY apps/server/package.json ./apps/server/package.json
COPY apps/web/package.json ./apps/web/package.json
RUN npm ci --no-audit --no-fund

COPY . .
RUN npm run build

ENV NODE_ENV=production \
    PORT=8787

RUN mkdir -p /app/apps/server/data/uploads \
    && useradd -m appuser \
    && chown -R appuser:appuser /app

USER appuser
EXPOSE 8787
VOLUME ["/app/apps/server/data"]

CMD ["node", "apps/server/src/index.js"]
