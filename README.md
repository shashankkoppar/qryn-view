# qryn-view: a Kibana-style log explorer for qryn / Loki

A fork of [metrico/qryn-view](https://github.com/metrico/qryn-view) (v3.6.4)
reworked into a **Kibana Discover-like UI for logs**. It's meant for teams
moving from the ELK stack to [qryn / gigapipe](https://github.com/metrico/gigapipe)
(or another Loki-compatible API) who want the log search they're used to.

![Discover view](docs/screenshots/discover.png)

## Features

- **Discover-style log list**: time, level badge, container and message on
  one line, with the line's labels and JSON fields underneath (like `_source`).
  The page scrolls like Kibana, and more lines load as you scroll down.
- **Histogram ("Logs Volume")** of the whole query, split by level, with the
  hit count. Drag across it to zoom in, then zoom out or reset.
- **Search bar and filters**: free-text search, quick-filter pills for common
  labels (cluster, namespace, container, level; you can change them), and
  **+ Add filter** for any label or JSON field (is, is not, exists, does not
  exist). Each filter pill can be disabled, inverted, edited or removed.
- **Field sidebar**: every label and JSON field in the results, with its top 5
  values over the whole time range. Click + / − to filter, or add the field as
  a column.
- **Expanded document**: a table and the JSON of each line, with filter
  buttons on every field. You can filter on text you select in the message.
- **View surrounding logs**, **View single document** (a shareable page with
  one line) and **View trace** (links a `trace_id` to Jaeger, Tempo, etc.).
- **Share** (short `/goto/<id>` links), **Saved searches**, **Inspect** (the
  LogQL, time range, request timings and a `curl` command), auto-refresh, a
  UTC / local time switch, keyboard shortcuts (`j` / `k`, `Enter`, `?`) and
  light and dark themes.

| Expanded document | Field top values |
|---|---|
| ![Document](docs/screenshots/document.png) | ![Field values](docs/screenshots/field-values.png) |

| Quick filters | Dark theme |
|---|---|
| ![Quick filters](docs/screenshots/quick-filter.png) | ![Dark](docs/screenshots/dark.png) |

This fork is logs-only: the Metrics, Traces and Flux data sources from
upstream are hidden.

## Try it

The example stack runs ClickHouse, gigapipe, a generator of made-up logs and
this UI:

```sh
cd examples
docker compose up -d --build
open http://localhost:8080
```

## Run it

One image serves the UI with nginx, forwards the Loki API to your qryn, and
runs the small service behind Share and Saved searches:

```sh
docker build -t qryn-view .
docker run -p 8080:8080 \
  -e QRYN_UPSTREAM=http://qryn:3100 \
  -v qryn-view-links:/data/links \
  qryn-view
```

| Env var | Default | |
|---|---|---|
| `QRYN_UPSTREAM` | `http://qryn:3100` | The Loki-compatible API (qryn / gigapipe). |
| `BASE_LABEL` | `cluster` | A label every stream has. The default query is `{<BASE_LABEL>=~".+"}`. |
| `QUICK_FILTERS` | `cluster:Cluster,namespace:Namespace,container:Container,log_level:Level` | The quick-filter pills, as `label:Title` pairs. |
| `TRACE_URL` | *(off)* | Shows **View trace** on lines that have a trace id, e.g. `https://jaeger.example.com/trace/{traceId}`. Stream labels can be used too, e.g. `{cluster}`. |
| `LINKS_UPSTREAM` | `http://127.0.0.1:8090` | The links service, which runs in the same container by default. |
| `LINKS_DIR` | `/data/links` | Where short links and saved searches are kept. Mount a volume here so they survive restarts. |

There's no login. Put it behind your own auth proxy (oauth2-proxy, for
example). If the proxy sends `X-Forwarded-Email`, saved searches show who
saved them.

### What your logs should look like

The defaults suit Kubernetes logs shipped by Fluent Bit, Promtail, Vector and
similar:

- labels like `cluster`, `namespace`, `container`, `pod` and `log_level`
  (change `BASE_LABEL` / `QUICK_FILTERS` for others). **View surrounding
  logs** uses `cluster`, `namespace` and `container`.
- JSON log lines are parsed (`| json`), and their fields are shown, filterable
  and listed in the sidebar. The message is taken from `message`, `msg`, `log`
  or `error`.
- The level comes from the `log_level` / `level` label or the JSON
  `level` / `severity` field. The histogram is split by the `log_level` label.

## Develop

```sh
pnpm install
pnpm run dev    # https://localhost:5173; set VITE_API_URL in packages/main/.env to your qryn
cd packages/main && npx vitest run src/appConfig.test.ts   # the image build runs every test listed in the Dockerfile
cd links && go test ./...
```

`docker build .` runs the unit tests and the type-check before building.

## Credits and license

Based on [qryn-view](https://github.com/metrico/qryn-view) by
[metrico / QXIP](https://github.com/metrico), licensed under the
[AGPL-3.0](LICENSE). This fork is AGPL-3.0 as well. Its changes are in this
repository's git history, on top of upstream v3.6.4 (`f44f6e9`). The original
README is in [docs/UPSTREAM-README.md](docs/UPSTREAM-README.md).

Kibana is a trademark of Elasticsearch B.V. This project isn't affiliated
with Elastic or with metrico.
