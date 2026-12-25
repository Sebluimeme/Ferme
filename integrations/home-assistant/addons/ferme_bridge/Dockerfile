FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN apk add --no-cache tzdata && npm ci --omit=dev --ignore-scripts --no-audit --no-fund
ENV TZ=Europe/Paris
COPY app/ ./
CMD ["node", "addon-runner.mjs"]
