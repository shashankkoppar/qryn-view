"""Push made-up logs from a few fake Kubernetes services to a Loki API."""
import json
import os
import random
import time
import urllib.request

URL = os.environ.get("LOKI_URL", "http://localhost:3100") + "/loki/api/v1/push"

SERVICES = {
    # container: (namespace, routes)
    "web-frontend": ("shop", ["/", "/products", "/products/42", "/cart", "/search?q=shoes"]),
    "orders-api": ("shop", ["/api/orders", "/api/orders/1187", "/api/orders/1187/items"]),
    "payments-api": ("payments", ["/api/charge", "/api/refund", "/api/methods"]),
    "auth-service": ("platform", ["/oauth/token", "/oauth/authorize", "/userinfo"]),
    "stock-worker": ("shop", []),
}
CLUSTERS = ["prod-eu-1", "prod-us-1", "staging-1"]
WORKER_MSGS = [
    "synced stock for {n} products",
    "reserved {n} items for order",
    "cache refreshed in {ms}ms",
]
ERRORS = [
    "upstream timeout after {ms}ms",
    "connection refused: db-primary:5432",
    "payment declined: insufficient funds",
    "token expired",
]


def hexid(n):
    return "".join(random.choice("0123456789abcdef") for _ in range(n))


def line(container, routes):
    level = random.choices(["info", "warn", "error", "debug"], [80, 10, 5, 5])[0]
    ms = random.randint(2, 900) if level != "error" else random.randint(900, 5000)
    doc = {"level": level, "service": container, "trace_id": hexid(32)}
    if routes:
        method = random.choice(["GET", "GET", "GET", "POST", "PUT"])
        status = {"error": random.choice([500, 502, 503]), "warn": random.choice([404, 429])}.get(level, 200)
        doc.update(method=method, path=random.choice(routes), status=status, duration_ms=ms,
                   user_agent=random.choice(["Mozilla/5.0", "curl/8.7", "okhttp/4.12"]))
        doc["message"] = random.choice(ERRORS).format(ms=ms) if level == "error" else f"{method} {doc['path']} {status} {ms}ms"
    else:
        doc["message"] = random.choice(ERRORS if level == "error" else WORKER_MSGS).format(n=random.randint(1, 500), ms=ms)
    return level, json.dumps(doc)


def push(now=None, n=None):
    streams = {}
    now = now or time.time_ns()
    for i in range(n or random.randint(20, 60)):
        container = random.choice(list(SERVICES))
        ns, routes = SERVICES[container]
        cluster = random.choice(CLUSTERS)
        level, body = line(container, routes)
        pod = f"{container}-{abs(hash((cluster, container))) % 9000 + 1000:x}-{random.choice('abcde')}"
        labels = {"cluster": cluster, "namespace": ns, "container": container, "pod": pod, "log_level": level}
        key = tuple(sorted(labels.items()))
        streams.setdefault(key, []).append([str(now - random.randint(0, 2_000_000_000)), body])
    payload = {"streams": [{"stream": dict(k), "values": sorted(v)} for k, v in streams.items()]}
    req = urllib.request.Request(URL, json.dumps(payload).encode(), {"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=10).read()


# wait for the Loki API, then backfill the last 30 minutes once
while True:
    try:
        push()
        break
    except Exception as e:
        print("waiting for", URL, "-", e)
        time.sleep(2)

# so the histogram has some history
start = time.time_ns() - 30 * 60 * 10**9
for step in range(0, 30 * 60, 10):
    try:
        busy = 1 + (step // 300) % 3  # a little wave in the volume
        push(start + step * 10**9, random.randint(15, 40) * busy)
    except Exception as e:
        print("backfill failed:", e)
        break

while True:
    try:
        push()
    except Exception as e:  # gigapipe still starting, etc.
        print("push failed:", e)
    time.sleep(2)
