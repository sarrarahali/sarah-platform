#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

docker info --format '{{.ServerVersion}}' >/dev/null || { echo 'Start Docker before running this script.' >&2; exit 1; }
for package in backend frontend; do
  if [[ ! -f "$package/node_modules/.package-lock.json" ]]; then
    npm --prefix "$package" ci --no-audit --no-fund
  fi
done

node scripts/prepare-demo.cjs
if [[ ${1:-} == --prepare-only ]]; then exit 0; fi

docker compose up -d prometheus alertmanager grafana

node backend/src/app.js &
backend_pid=$!
(cd frontend && exec node node_modules/vite/bin/vite.js) &
frontend_pid=$!
trap 'kill "$backend_pid" "$frontend_pid" 2>/dev/null || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
echo 'Frontend: http://localhost:5173 | API readiness: http://127.0.0.1:3000/health'
echo 'Grafana: http://localhost:3001/dashboards'
while kill -0 "$backend_pid" 2>/dev/null && kill -0 "$frontend_pid" 2>/dev/null; do
  sleep 1
done
if ! kill -0 "$backend_pid" 2>/dev/null; then
  wait "$backend_pid"
else
  wait "$frontend_pid"
fi
