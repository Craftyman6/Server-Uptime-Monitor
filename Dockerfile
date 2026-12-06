# Server Uptime Monitor — production image
FROM node:22-alpine

# iputils ping: the app shells out to `ping -c 1 -W 1 <ip>`
RUN apk add --no-cache iputils-ping

WORKDIR /app
ENV NODE_ENV=production \
    DATA_DIR=/data \
    PORT=3000

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY server.js stats.js ./
COPY public ./public

# history.json lives on a volume so it survives redeploys
RUN mkdir -p /data && chown node:node /data
USER node

EXPOSE 3000
CMD ["node", "server.js"]
