# ==============================================================================
# CAMBIUM RESEARCH PLATFORM — CLIENT DOCKERFILE
# Multi-stage production container for Next.js 16 App Router frontend
# ==============================================================================

# Stage 1: Build & Dependencies
FROM node:20-alpine AS builder

WORKDIR /app

# Install libc6-compat for Next.js native binaries on Alpine Linux
RUN apk add --no-cache libc6-compat

# Install dependencies with frozen lockfile
COPY package*.json ./
RUN npm ci

# Copy configuration, source code, design tokens, and static assets
COPY tsconfig.json next.config.ts tailwind.config.ts postcss.config.* ./
COPY next-env.d.ts* components.json* eslint.config.* ./
COPY app ./app
COPY components ./components
COPY lib ./lib
COPY public ./public
COPY public_logo ./public_logo
COPY scripts ./scripts
COPY tokens ./tokens

# Build Next.js standalone application (disabling build telemetry)
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ARG NEXT_PUBLIC_API_URL=http://localhost:5000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
RUN npm run build

# Stage 2: Minimal Production Runtime
FROM node:20-alpine AS runner

WORKDIR /app

# Install runtime libc6-compat
RUN apk add --no-cache libc6-compat

ENV NODE_ENV=production
ENV PORT=3000
ENV NEXT_TELEMETRY_DISABLED=1

# Security: Run as unprivileged node user
USER node

# Copy standalone runtime from builder with non-root ownership
COPY --chown=node:node --from=builder /app/public ./public
COPY --chown=node:node --from=builder /app/.next/standalone ./
COPY --chown=node:node --from=builder /app/.next/static ./.next/static

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/ || exit 1

CMD ["node", "-e", "const fs = require('fs'); const target = fs.existsSync('./server.js') ? './server.js' : (fs.existsSync('./client/server.js') ? './client/server.js' : './app/server.js'); require(target);"]
