FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY demo/package.json demo/
RUN npm ci -w demo --omit=dev
COPY demo demo
WORKDIR /app/demo
