# ── TraceBoard — Static SPA Image ───────────────────────────
#
# Multi-stage build:
#   Stage 1 (builder) — Node 24 Alpine: install deps + rsbuild build → dist/
#   Stage 2 (runtime) — nginx:1.28.3-alpine serving dist/ on port 8080
#
# There is no BFF and no Node process at runtime: this is a pure static bundle.
# Everything the browser needs is baked in at BUILD time from .env.production
# (and the --build-arg overrides below), because a static image has no server
# that could inject configuration later.
#
# CI builds this image with NODE_AUTH_TOKEN available as a BuildKit secret.
# ─────────────────────────────────────────────────────────────────────────────

# ── Stage 1: Build ────────────────────────────────────────────────────────────
FROM node:24-alpine AS builder

RUN corepack enable

WORKDIR /app

# Copy manifests first for layer caching. Lockfile is optional: `pnpm-lock.yaml*`
# matches zero files in BuildKit (repos that have not committed a lockfile yet).
COPY .npmrc package.json pnpm-lock.yaml* ./

# NODE_AUTH_TOKEN passed as a BuildKit secret so the token never lands in a layer.
RUN --mount=type=secret,id=npm_token,env=NODE_AUTH_TOKEN \
    if [ -f pnpm-lock.yaml ]; then pnpm install --frozen-lockfile; else pnpm install; fi

COPY index.html tsconfig.json rsbuild.config.ts tailwind.config.js postcss.config.js ./
COPY .env.production ./
COPY public ./public
COPY src ./src

# Build-time configuration. Override per environment in CI:
#   docker buildx build --build-arg VITE_API_BASE_URL=https://api.staging.example.com ...
ARG VITE_API_BASE_URL=
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

ARG VITE_AUTH0_DOMAIN=
ENV VITE_AUTH0_DOMAIN=${VITE_AUTH0_DOMAIN}

ARG VITE_AUTH0_CLIENT_ID=
ENV VITE_AUTH0_CLIENT_ID=${VITE_AUTH0_CLIENT_ID}

ARG VITE_AUTH0_AUDIENCE=
ENV VITE_AUTH0_AUDIENCE=${VITE_AUTH0_AUDIENCE}

RUN pnpm build

# ── Stage 2: Runtime ──────────────────────────────────────────────────────────
FROM nginx:1.28.3-alpine

# Static bundle → nginx root
COPY --from=builder /app/dist /usr/share/nginx/html

# nginx config: SPA history fallback, CORS for the Module Federation remote,
# long-lived cache on hashed assets, /health for Kubernetes probes.
COPY docker/nginx.conf /etc/nginx/nginx.conf

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
