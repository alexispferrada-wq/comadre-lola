FROM node:20-alpine
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY backend/server.js backend/mail-plantilla.js ./
COPY public/ ./
EXPOSE 3006
CMD ["node", "server.js"]
