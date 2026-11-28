# Build the same frontend and serve it with same-origin API forwarding.
FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY backend/package.json backend/package.json
COPY frontend/package.json frontend/package.json
RUN npm ci --workspace frontend --include-workspace-root --include=dev
COPY frontend frontend
ENV VITE_AYU_PREVIEW_DEMO=true VITE_AYU_CONTAINER_DEMO=true
RUN npm run build --prefix frontend
FROM nginx:1.27-alpine
COPY frontend/docker/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html
EXPOSE 80
