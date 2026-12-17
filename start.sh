#!/usr/bin/env bash
set -e

PYSCF_PID=""
NODE_PID=""

cleanup() {
  if [ -n "$NODE_PID" ]; then
    kill "$NODE_PID" 2>/dev/null || true
  fi
  if [ -n "$PYSCF_PID" ]; then
    kill "$PYSCF_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

# Start local PySCF microservice when configured to use loopback inside the container
if [ -z "${PYSCF_SERVICE_URL:-}" ] || [ "${PYSCF_SERVICE_URL}" = "http://127.0.0.1:8000" ] || [ "${PYSCF_SERVICE_URL}" = "http://localhost:8000" ]; then
  uvicorn app:app --app-dir pyscf-service --host 127.0.0.1 --port 8000 --log-level warning &
  PYSCF_PID=$!

  # Wait up to 30s for Uvicorn + PySCF import readiness
  for _ in $(seq 1 30); do
    if python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health', timeout=2)" >/dev/null 2>&1; then
      break
    fi
    sleep 1
  done
fi

./node_modules/.bin/tsx server.ts &
NODE_PID=$!

wait "$NODE_PID"
