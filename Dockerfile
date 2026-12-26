FROM node:26-alpine AS build
WORKDIR /src
COPY web ./web
COPY chromeos ./chromeos
COPY scripts/build-web.mjs ./scripts/build-web.mjs
ARG SCRATCHPAD_GOOGLE_WEB_CLIENT_ID=
RUN SCRATCHPAD_GOOGLE_WEB_CLIENT_ID="$SCRATCHPAD_GOOGLE_WEB_CLIENT_ID" node scripts/build-web.mjs /opt/scratchpad

FROM node:26-alpine
ENV PORT=8080 \
    SCRATCHPAD_BIND=0.0.0.0 \
    SCRATCHPAD_ORIGIN=http://127.0.0.1:8080
WORKDIR /app
COPY --from=build --chown=node:node /opt/scratchpad ./web
COPY --chown=node:node scripts/serve-web.mjs ./scripts/serve-web.mjs
USER node
EXPOSE 8080
CMD ["node", "scripts/serve-web.mjs", "web"]
