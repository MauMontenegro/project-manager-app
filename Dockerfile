# Front para Cloud Run: compila la SPA y la sirve con nginx en el puerto 8080.
#
#   docker build --build-arg VITE_API_URL=https://<api> --build-arg VITE_AUTH_ENABLED=true -t project-manager-app .
#
# Las VITE_* quedan fijas en el bundle al compilar: cada ambiente necesita su propia imagen.

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .

# Dirección pública de la API, sin /api/v1.
ARG VITE_API_URL
# true en todo ambiente desplegado: sin login, la API (AUTH_ENABLED=true) responde 401.
ARG VITE_AUTH_ENABLED=true
RUN test -n "$VITE_API_URL" || (echo "Falta --build-arg VITE_API_URL" && exit 1)
RUN pnpm build

FROM nginxinc/nginx-unprivileged:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
