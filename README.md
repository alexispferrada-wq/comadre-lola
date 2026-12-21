# La Comadre Lola

Sitio web, Carta Digital, panel de administración y backend API de **La Comadre Lola** (Quilicura, Chile).

## Estructura

```text
public/              Sitio público y paneles (index, carta, admin, login, garzon, assets WebP, js)
backend/             API Express + PostgreSQL + Resend + imgproxy (server.js, mail-plantilla.js)
data/                Catálogo estructurado (carta-real.json: 164 ítems · 16 categorías)
scripts/             Utilidades (deploy.sh, build-carta-json.mjs)
tests/               Suite QA automatizada (qa-suite.test.js)
Dockerfile           Build único de producción (compatible con VPS /app y volumen lola_uploads)
```

## Comandos

```bash
npm test             # Ejecuta la suite QA automatizada
npm start            # Inicia el servidor local (backend/server.js)
npm run dev          # Inicia en modo desarrollo (nodemon)
npm run deploy       # Ejecuta QA, sincroniza con trackvps, reconstruye Docker y verifica HTTPS
npm run build:carta  # Regenera data/carta-real.json desde el documento fuente
```
