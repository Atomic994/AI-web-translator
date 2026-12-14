FROM --platform=$BUILDPLATFORM node:24.15.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit

FROM deps AS build
COPY . .
RUN npm run build

FROM deps AS local-build
COPY . .
RUN npm run build:local

FROM nginx:1.28.2-alpine AS local
COPY deploy/nginx.local.conf /etc/nginx/conf.d/default.conf
COPY --from=local-build /app/dist-local/ /usr/share/nginx/html/
EXPOSE 8687

FROM node:24.15.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8687 DATABASE_PATH=/data/translator.sqlite ADMIN_BOOTSTRAP=1 STATIC_ROOT=/app/dist
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit \
    && mkdir -p /data && chown node:node /data
COPY server/ ./server/
COPY shared/ ./shared/
COPY src/constants/ ./src/constants/
COPY scripts/ ./scripts/
COPY migrations/ ./migrations/
COPY --from=build /app/dist/ ./dist/
USER node
EXPOSE 8687
CMD ["node","--disable-warning=ExperimentalWarning","--experimental-transform-types","server/src/entry/node.ts"]
