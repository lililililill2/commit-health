# syntax=docker/dockerfile:1
# Build from the repository root:
#   docker build -f apps/web/Dockerfile -t commit-health-web .
# NEXT_PUBLIC_* values are compiled into the bundle, so pass them as build args, not at runtime.

ARG NODE_VERSION=24.15.0

FROM node:${NODE_VERSION}-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    NEXT_TELEMETRY_DISABLED=1
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc* ./
COPY apps/web/package.json apps/web/
COPY apps/server/package.json apps/server/
RUN --mount=type=cache,id=pnpm-store,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @commit-health/web

COPY apps/web apps/web
# The web build copies the meal catalog from the server sources (scripts/prepare-foods.mjs).
COPY apps/server/src/modules/meals/foods-final.json apps/server/src/modules/meals/serving-references.json apps/server/src/modules/meals/

ARG NEXT_PUBLIC_API_BASE_URL
ARG NEXT_PUBLIC_STRETCH_POSE_MODEL_URL
ARG NEXT_PUBLIC_STRETCH_POSE_LEFT_LABEL
ARG NEXT_PUBLIC_STRETCH_POSE_RIGHT_LABEL
ARG NEXT_PUBLIC_STRETCH_POSE_NEUTRAL_LABEL
ARG NEXT_PUBLIC_STRETCH_POSE_FLIP_INPUT
# Unset empty build args: the app treats an empty string differently from a missing value
# (an empty API base URL would drop the /api prefix). API_SERVER_ORIGIN stays unset because the
# proxy in front of the containers routes /api.
RUN for name in NEXT_PUBLIC_API_BASE_URL NEXT_PUBLIC_STRETCH_POSE_MODEL_URL \
      NEXT_PUBLIC_STRETCH_POSE_LEFT_LABEL NEXT_PUBLIC_STRETCH_POSE_RIGHT_LABEL \
      NEXT_PUBLIC_STRETCH_POSE_NEUTRAL_LABEL NEXT_PUBLIC_STRETCH_POSE_FLIP_INPUT; do \
      eval "[ -n \"\${$name}\" ] || unset $name"; \
    done \
    && unset API_SERVER_ORIGIN \
    && NODE_ENV=production NEXT_BUILD_OUTPUT=standalone pnpm --filter @commit-health/web build

FROM node:${NODE_VERSION}-bookworm-slim AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))"
CMD ["node", "apps/web/server.js"]
