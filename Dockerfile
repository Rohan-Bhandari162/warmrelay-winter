FROM node:24-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && mkdir /data && chown node /data
COPY app.js locations.js index.html style.css rules.cedar drive.js server.js map.js view.js ./
ENV HOST=0.0.0.0 PORT=3000 DB=/data/relay.db
USER node
EXPOSE 3000
CMD ["node","server.js"]
