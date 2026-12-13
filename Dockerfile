FROM node:24.15.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit

FROM deps AS build
COPY . .
RUN npm run build

FROM node:24.15.0-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8080 DATABASE_PATH=/data/translator.sqlite ADMIN_BOOTSTRAP=1 STATIC_ROOT=/app/dist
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
EXPOSE 8080
CMD ["node","--disable-warning=ExperimentalWarning","--experimental-transform-types","server/src/entry/node.ts"]
