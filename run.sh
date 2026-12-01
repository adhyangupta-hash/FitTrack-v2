#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [[ -x "$ROOT/.node/bin/node" ]]; then
  export PATH="$ROOT/.node/bin:$PATH"
fi

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed."
  echo "Install it from https://nodejs.org (version 20.12+), then run:"
  echo "  npm install && npm start"
  exit 1
fi

# Install packages the first time, and again whenever package-lock.json
# changes (e.g. after an update added or upgraded a package).
if [[ ! -d node_modules || package-lock.json -nt node_modules/.package-lock.json ]]; then
  echo "Installing packages..."
  npm install --no-audit --no-fund
fi

npm start
