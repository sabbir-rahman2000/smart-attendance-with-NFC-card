FROM node:22-bookworm-slim

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV DATABASE_URL=file:/app/data/attendance.db
WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends openssl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --include=dev

COPY . .
RUN npx prisma generate \
    && mkdir -p /app/data \
    && chown -R node:node /app

RUN npm run build

USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:deploy && npm start"]
