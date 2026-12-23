# ==============================================================================
# Stage 1: Compilación de la aplicación Angular 22 PWA
# ==============================================================================
FROM node:24-alpine AS builder

WORKDIR /app

# Instalar dependencias de forma reproducible aprovechando caché de capas
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Copiar código fuente y compilar bundle de producción (PWA)
COPY . .
RUN npm run build

# ==============================================================================
# Stage 2: Runtime endurecido Nginx sin privilegios de root (OWASP / ISO 27001)
# ==============================================================================
FROM nginxinc/nginx-unprivileged:1.27-alpine AS runtime

# Variable configurable en tiempo de ejecución para el Reverse Proxy del backend FastAPI
ENV API_UPSTREAM=http://host.docker.internal:8000

# Copiar plantilla Nginx (procesada automáticamente por envsubst al iniciar el contenedor)
COPY deploy/nginx.docker.conf.template /etc/nginx/templates/default.conf.template

# Copiar artefactos compilados de la PWA con permisos de solo lectura para el usuario nginx
COPY --from=builder --chown=101:101 /app/dist/app-sidh/browser /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
