FROM node:24-alpine
ENV NODE_ENV=production ESCUCHA=0.0.0.0 DATOS=/datos
WORKDIR /app
COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && mkdir /datos && chown node:node /datos
COPY --chown=node:node servidor ./servidor
COPY --chown=node:node public ./public
USER node
VOLUME /datos
EXPOSE 8095
HEALTHCHECK --interval=60s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:8095/salud || exit 1
CMD ["node", "--disable-warning=ExperimentalWarning", "servidor/servidor.js"]
