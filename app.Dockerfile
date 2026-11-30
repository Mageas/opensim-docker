# syntax=docker/dockerfile:1

# One of the three sites, picked with APP: web (the account portal), maps or admin.
#   docker build -f app.Dockerfile --build-arg APP=web .

ARG NODE_VERSION=26
ARG PNPM_VERSION=12.9.1


# Build stage

FROM node:${NODE_VERSION}-alpine AS build
ARG PNPM_VERSION
ARG APP

RUN test -n "${APP}" || { echo "Set the build argument APP to web, maps or admin" >&2; exit 1; }

# Node 25 and later no longer ship corepack.
RUN npm install --global "pnpm@${PNPM_VERSION}"

# Built from the repository's root: the site takes code from packages/shared, which its
# Vite build bundles. Every package.json comes in, so the lockfile matches the workspace.
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY web/package.json web/
COPY maps/package.json maps/
COPY admin/package.json admin/
RUN pnpm install --frozen-lockfile --filter "opensim-${APP}..."

COPY packages/shared packages/shared
COPY ${APP} ${APP}
RUN pnpm --filter "opensim-${APP}" exec vite build \
 && pnpm --filter "opensim-${APP}" deploy --prod --legacy --ignore-scripts /deploy


# Runtime stage

FROM node:${NODE_VERSION}-alpine
ARG APP
# The map answers its health check under /api: any other path there is a region's address.
ARG HEALTH_PATH=/health

LABEL org.opencontainers.image.title="OpenSim ${APP}" \
      org.opencontainers.image.description="The ${APP} site of an OpenSim standalone grid"

ENV NODE_ENV=production \
    PORT=3000 \
    HEALTH_PATH=${HEALTH_PATH}

WORKDIR /app
COPY --from=build /deploy/package.json ./
COPY --from=build /deploy/node_modules node_modules
COPY --from=build /repo/${APP}/build build
# Run once per deploy, as root on the database, by the web-setup service. It needs mysql2
# only, which every site has.
COPY --from=build /repo/packages/shared/src/server/setup-db.ts scripts/setup-db.ts

# The node image's own unprivileged user.
USER node

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + process.env.PORT + process.env.HEALTH_PATH).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"

CMD ["node", "build/index.js"]
