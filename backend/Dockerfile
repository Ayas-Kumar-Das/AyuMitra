# Build dependencies without copying local credentials or private data.
FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --omit=dev --workspace backend --include-workspace-root
COPY backend/src backend/src
COPY backend/models backend/models
COPY backend/migrations backend/migrations
COPY backend/datasets/local-reference backend/datasets/local-reference
EXPOSE 3002
USER node
CMD ["node", "backend/src/container-server.js"]
