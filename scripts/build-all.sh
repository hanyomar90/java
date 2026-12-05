#!/usr/bin/env bash
# Builds the Angular SPA, embeds it in the Quarkus app and packages one runnable jar.
# Usage: scripts/build-all.sh [postgres|oracle|mysql|mssql]
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd)
DB=${1:-postgres}
(cd "$ROOT/frontend" && npm ci --no-audit --no-fund && npx ng build)
rm -rf "$ROOT/backend/src/main/resources/META-INF/resources"
mkdir -p "$ROOT/backend/src/main/resources/META-INF/resources"
cp -r "$ROOT/frontend/dist/trade-portal/browser/." "$ROOT/backend/src/main/resources/META-INF/resources/"
PROFILE_ARG=""
[ "$DB" != "postgres" ] && PROFILE_ARG="-Dquarkus.profile=$DB"
(cd "$ROOT/backend" && mvn -B -q package -DskipTests $PROFILE_ARG)
echo "Built backend/target/quarkus-app/quarkus-run.jar for $DB"
