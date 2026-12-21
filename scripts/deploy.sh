#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
REMOTE_HOST="${LOLA_SSH_HOST:-trackvps}"
REMOTE_DIR="${LOLA_REMOTE_DIR:-/opt/trackai-infra/lola-backend}"

echo "🧪 Ejecutando suite QA local..."
npm --prefix "$ROOT_DIR" test

echo "📦 Sincronizando proyecto limpio hacia ${REMOTE_HOST}:${REMOTE_DIR}..."
rsync -av --delete \
  --exclude='.env*' \
  --exclude='node_modules' \
  --exclude='.git' \
  --exclude='assets/uploads' \
  --include='/Dockerfile' \
  --include='/.dockerignore' \
  --include='/backend/***' \
  --include='/public/***' \
  --exclude='*' \
  "$ROOT_DIR/" "${REMOTE_HOST}:${REMOTE_DIR}/"

echo "🐳 Reconstruyendo lola-backend en ${REMOTE_HOST}..."
ssh -o BatchMode=yes "$REMOTE_HOST" 'cd /opt/trackai-infra && docker compose up -d --build lola-backend'

echo "🩺 Verificando producción en vivo..."
for i in {1..10}; do
  if curl -fsS -m 5 https://api.lacomadrelola.cl/api/health >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

curl -fsS -m 8 https://api.lacomadrelola.cl/api/health && echo ""
for path in "/" "/carta" "/admin" "/login" "/garzon"; do
  code="$(curl -sS -o /dev/null -w "%{http_code}" -m 8 "https://lacomadrelola.cl${path}")"
  echo "  ${code} -> https://lacomadrelola.cl${path}"
  test "$code" -eq 200
done

echo "✅ Deploy completado y verificado."
