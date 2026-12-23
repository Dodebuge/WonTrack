FROM node:24-alpine AS build
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json tsconfig.node.json ./
COPY public public
COPY src src
# 타입 검사는 CI 에서 이미 했습니다.
RUN npx vite build

FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /src/dist /srv
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s --start-interval=1s --start-period=10s \
	CMD wget -qO /dev/null http://127.0.0.1/ || exit 1
