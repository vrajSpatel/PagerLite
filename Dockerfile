FROM node:22-alpine AS dashboard
WORKDIR /app
COPY package.json package-lock.json ./
COPY dashboard/package.json dashboard/
RUN npm ci -w dashboard
COPY dashboard dashboard
RUN npm run build

FROM node:22-alpine
RUN apk add --no-cache openssl
WORKDIR /app
COPY package.json package-lock.json ./
COPY server/package.json server/
RUN npm ci -w server --omit=dev
COPY server server
RUN cd server && npx prisma generate
COPY runbooks runbooks
COPY --from=dashboard /app/dashboard/dist dashboard/dist
WORKDIR /app/server
CMD ["sh", "-c", "npx prisma migrate deploy && node prisma/seed.js && exec node src/index.js"]
