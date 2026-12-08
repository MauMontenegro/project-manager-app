# Front para Cloud Run: compila la SPA y la sirve con nginx en el puerto 8080.
#
#   docker build -t project-manager-app .   (requiere .env; el CI lo genera por ambiente)
#
# Las VITE_* quedan fijas en el bundle al compilar: cada ambiente necesita su propia imagen.

FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@11.17.0 --activate
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .

# Vite lee .env al compilar; sin estas variables el bundle apuntaría a localhost o quedaría sin login.
RUN grep -Eq '^VITE_API_URL=.+' .env || (echo "Falta VITE_API_URL en .env" && exit 1)
RUN grep -Eq '^VITE_AUTH_ENABLED=.+' .env || (echo "Falta VITE_AUTH_ENABLED en .env" && exit 1)
# Con login activo, sin estas el botón de entrar redirige a https://undefined/authorize.
RUN if grep -Eq '^VITE_AUTH_ENABLED=true' .env; then \
      for v in VITE_AUTH0_DOMAIN VITE_AUTH0_CLIENT_ID VITE_AUTH0_AUDIENCE; do \
        grep -Eq "^$v=.+" .env || { echo "Falta $v en .env"; exit 1; }; \
      done; \
    fi
RUN pnpm build

# mainline: la rama stable de esta imagen tarda en recibir las correcciones de seguridad de nginx.
FROM nginxinc/nginx-unprivileged:mainline-alpine
# Parches de seguridad de Alpine publicados después de la imagen base; luego vuelve al usuario sin privilegios.
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
