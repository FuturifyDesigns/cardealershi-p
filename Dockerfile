FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATA_DIR=/app-data/live BACKUP_DIR=/app-backups
COPY package*.json ./
RUN npm ci --omit=dev && mkdir /app-data /app-backups && chown node /app-data /app-backups
COPY --from=build /app/dist ./dist
COPY server ./server
COPY src/sample.js ./src/sample.js
USER node
EXPOSE 4173
CMD ["node", "server/index.mjs"]
