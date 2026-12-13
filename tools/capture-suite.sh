#!/bin/sh
# Runs the capture battery of src/dev-capture.ts section by section (one headless Chrome each).
#   tools/capture-suite.sh <url> <label> [armor]
#   tools/capture-suite.sh "http://localhost:5173/?seed=7" despues kimono
url=${1:-http://localhost:5173/?seed=7}; label=${2:-antes}; armor=${3:-kimono}
for part in ${PARTS:-vistas siluetas mov modos golpe golpeancho orient entornos}; do
  echo "== $label/$armor: $part"
  CAPTURE_TIMEOUT=${CAPTURE_TIMEOUT:-600} node "$(dirname "$0")/capture.mjs" "$url" "__ronin.cap.suite('$label', '$armor', ['$part'])" 2>&1 | tail -4
done
