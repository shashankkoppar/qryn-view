# Qryn View (Kibana-style fork): the UI, served by nginx, plus the small Go
# service behind Share (short links) and Saved searches, in one image.
#
#   docker build -t qryn-view .
#   docker run -p 8080:8080 -e QRYN_UPSTREAM=http://qryn:3100 qryn-view
#
# Settings (env vars) are listed in README.md.
ARG NODE_IMAGE=node:24-alpine
ARG NGINX_IMAGE=nginxinc/nginx-unprivileged:alpine
ARG GO_IMAGE=golang:1.27-alpine

FROM ${GO_IMAGE} AS links
WORKDIR /src
COPY links/ .
RUN go vet ./... && go test ./... \
    && CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /qryn-view-links .

FROM ${NODE_IMAGE} AS build
RUN corepack enable && corepack prepare pnpm@10.33.3 --activate
WORKDIR /src
# Dependencies first (manifests only), so this layer is cached until they change.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/main/package.json packages/main/
RUN pnpm install --frozen-lockfile
COPY . .
# Gate the image on the code: the unit tests, then the build (which
# type-checks with tsc before bundling).
RUN cd packages/main && npx vitest run \
      src/appConfig.test.ts \
      src/components/DataViews/components/Logs/KibanaRow.test.tsx \
      src/components/LabelBrowser/components/QueryBar/filterExpr.test.ts \
      theme/preference.test.ts \
      src/components/DataViews/components/Logs/FieldSidebar.test.ts \
      src/components/DataViews/components/Logs/loadMore.test.ts \
      src/components/DataViews/components/Logs/traceLink.test.ts \
      src/components/DataViews/components/Logs/messageFormat.test.ts \
      src/components/DataViews/components/Logs/fieldStats.test.ts \
      src/components/DataViews/components/widerRanges.test.ts \
      src/components/DataViews/components/inspectStats.test.ts \
      src/components/DataViews/components/Logs/timeFormat.test.ts \
      src/components/DataViews/components/Logs/shortcuts.test.ts \
      src/components/LabelBrowser/components/QueryBar/search.test.ts \
      src/components/QueryItem/QueryId.test.ts \
      src/components/DataViews/components/Charts/jquery-loader.test.ts \
      src/components/DataViews/components/Charts/volume.test.ts \
      src/components/DataViews/components/Charts/chartRange.test.ts \
      src/components/LabelBrowser/components/QueryBar/volumeStep.test.ts \
      src/components/LabelBrowser/components/QueryBar/labelsApi.test.ts \
      src/components/LabelBrowser/components/QueryBar/searchesApi.test.ts
RUN pnpm run build

FROM ${NGINX_IMAGE}
USER root
RUN apk upgrade --no-cache && mkdir -p /data/links && chown 101:101 /data/links
COPY --from=build /src/packages/main/dist /usr/share/nginx/html
COPY --from=links /qryn-view-links /usr/local/bin/qryn-view-links
# Rendered by the nginx entrypoint (envsubst) at start-up.
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
# Starts the links service before nginx (unless LINKS_UPSTREAM points elsewhere).
COPY docker/40-links.sh /docker-entrypoint.d/40-links.sh
USER 101
VOLUME /data/links
# Loki-compatible API (qryn / gigapipe); the UI calls it on its own origin and nginx forwards.
ENV QRYN_UPSTREAM=http://qryn:3100
ENV LINKS_UPSTREAM=http://127.0.0.1:8090
ENV LINKS_DIR=/data/links
ENV BASE_LABEL=cluster
ENV QUICK_FILTERS=
ENV TRACE_URL=
EXPOSE 8080
