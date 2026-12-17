FROM node:24-bookworm-slim AS frontend
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY shared /shared
COPY client/ ./
RUN npm run build

FROM node:24-bookworm-slim
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev
COPY shared /shared
COPY server/src ./src
COPY server/database ./database
COPY --from=frontend /client/dist ./public
USER node
EXPOSE 3000
CMD ["sh", "-c", "node database/setup.js && exec node src/server.js"]
