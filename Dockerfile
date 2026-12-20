FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node /data
COPY public/ ./public/
COPY src/ ./src/
ENV HOST=0.0.0.0 PORT=3000 DB=/data/relay.db
USER node
EXPOSE 3000
CMD ["node","src/server.js"]
