FROM node:24.15.0-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --prefer-offline --no-audit

FROM deps AS build
COPY . .
RUN npm run build

FROM node:24.15.0-bookworm-slim AS api
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=8787 DATABASE_PATH=/data/translator.sqlite ADMIN_BOOTSTRAP=1
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --prefer-offline --no-audit \
    && mkdir -p /data && chown node:node /data
COPY server/ ./server/
COPY shared/ ./shared/
COPY src/constants/ ./src/constants/
COPY scripts/ ./scripts/
COPY migrations/ ./migrations/
USER node
EXPOSE 8787
CMD ["npm","start"]

FROM nginx:1.28.2-alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist/ /usr/share/nginx/html/
