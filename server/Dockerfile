FROM node:20-alpine AS base

# argon2 needs build tools for native compilation
RUN apk add --no-cache python3 make g++
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

# Install dependencies
COPY package.json pnpm-lock.yaml* ./
COPY prisma ./prisma/
RUN pnpm install --frozen-lockfile 2>/dev/null || pnpm install

# Generate Prisma client
RUN pnpm db:generate

# Copy source and build
COPY . .
RUN pnpm build

# ── Production image ────────────────────────────────────────────────────────
FROM node:20-alpine
RUN apk add --no-cache python3 make g++
RUN corepack enable && corepack prepare pnpm@9.15.0 --activate
WORKDIR /app

COPY --from=base /app/node_modules ./node_modules
COPY --from=base /app/dist ./dist
COPY --from=base /app/prisma ./prisma
COPY --from=base /app/package.json ./

# Also copy seed source + tsx for first-run seeding
COPY --from=base /app/prisma/seed.ts ./prisma/seed.ts

EXPOSE 4000

# Entrypoint script: push schema, seed on first run, then start server
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh
ENTRYPOINT ["/docker-entrypoint.sh"]
