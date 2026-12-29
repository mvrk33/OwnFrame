FROM node:24-alpine
WORKDIR /app
COPY package.json server.js ./
COPY lib ./lib
COPY flows ./flows
COPY config ./config
COPY public ./public
RUN mkdir /data && chown node:node /data
USER node
ENV PIP_HOST=0.0.0.0 PIP_PORT=8500 PIP_DATA=/data
VOLUME /data
EXPOSE 8500
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8500/api/hello || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
