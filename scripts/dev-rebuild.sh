#!/usr/bin/env bash
# Rebuild the SPA into the backend and restart the jar against a fresh PostgreSQL database (demo/dev only).
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
(cd "$ROOT/frontend" && npx ng build >/dev/null)
rm -rf "$ROOT/backend/src/main/resources/META-INF/resources" && mkdir -p "$ROOT/backend/src/main/resources/META-INF/resources"
cp -r "$ROOT/frontend/dist/trade-portal/browser/." "$ROOT/backend/src/main/resources/META-INF/resources/"
pkill -f quarkus-run.jar || true
(cd "$ROOT/backend" && mvn -B -q package -DskipTests)
sudo -u postgres psql -q -c "drop database if exists trade" -c "create database trade owner trade"
nohup java -jar "$ROOT/backend/target/quarkus-app/quarkus-run.jar" > /tmp/be.log 2>&1 &
for i in $(seq 1 30); do curl -sf -o /dev/null http://localhost:8080/q/health/ready && break; sleep 1; done
echo "backend up"
