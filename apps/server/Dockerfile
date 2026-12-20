# syntax=docker/dockerfile:1
# Build from the repository root:
#   docker build -f apps/server/Dockerfile --target api -t commit-health-api .
#   docker build -f apps/server/Dockerfile --target migrate -t commit-health-migrate .
# Configuration (DATABASE_URL, Google OAuth, NEIS and URLs) is supplied at runtime, never baked in.

ARG NODE_VERSION=24.15.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/

FROM base AS build
# postinstall runs prisma generate, which needs the schema and config but no DB connection.
COPY apps/server/prisma apps/server/prisma
COPY apps/server/prisma.config.ts apps/server/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @commit-health/server
COPY apps/server apps/server
RUN pnpm --filter @commit-health/server build

FROM base AS prod-deps
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --prod --ignore-scripts --filter @commit-health/server

# One-off job: apply committed migrations with an approved DATABASE_URL_UNPOOLED/DATABASE_URL.
# Never run it from the API container start-up or from every Auto Scaling instance.
FROM build AS migrate
WORKDIR /repo/apps/server
USER node
CMD ["./node_modules/.bin/prisma", "migrate", "deploy"]

FROM node:${NODE_VERSION}-bookworm-slim AS api
ENV NODE_ENV=production \
    PORT=8080
WORKDIR /app
COPY --from=prod-deps --chown=node:node /repo/node_modules ./node_modules
COPY --from=prod-deps --chown=node:node /repo/apps/server/node_modules ./apps/server/node_modules
COPY --from=build --chown=node:node /repo/apps/server/package.json ./apps/server/package.json
COPY --from=build --chown=node:node /repo/apps/server/dist ./apps/server/dist
WORKDIR /app/apps/server
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main.js"]
