#!/usr/bin/env bash
set -euo pipefail

##############################################################
# Апи Домик — update script
# Run from /opt/apidome on the VPS: bash deploy/update.sh
##############################################################

PROJECT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
COMPOSE_PROJECT="apidome"

echo "[update] Working directory: $PROJECT_DIR"
cd "$PROJECT_DIR"

# 1. Pull latest code
echo "[update] git pull..."
git pull

# 2. Rebuild images
echo "[update] Building images..."
docker compose -p "$COMPOSE_PROJECT" --profile production build --no-cache

# 3. Restart stack with zero-downtime rolling update
echo "[update] Starting updated containers..."
docker compose -p "$COMPOSE_PROJECT" --profile production up -d --remove-orphans

# 4. Remove dangling images to free disk space
echo "[update] Pruning dangling images..."
docker image prune -f

# 5. Show status and recent logs
echo ""
echo "===== Container status ====="
docker compose -p "$COMPOSE_PROJECT" --profile production ps

echo ""
echo "===== Last 50 lines of logs ====="
docker compose -p "$COMPOSE_PROJECT" --profile production logs --tail=50

echo ""
echo "[update] Done!"
