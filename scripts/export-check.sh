#!/usr/bin/env bash
# Builds every export of every preset in clean projects, with zero edits:
# React + Tailwind v4, React + CSS, and the shadcn items installed by the shadcn CLI.
set -euo pipefail
cd "$(dirname "$0")/.."
H=scripts/export-check
npx vitest run --config vitest.exports.config.ts

for t in react-tailwind react-css shadcn; do
  (cd $H/$t && npm install --no-audit --no-fund --loglevel=error)
done

# shadcn: install each item with the real CLI, from the JSON file the app downloads
# served over http, the way a registry URL is installed
(cd $H/shadcn/items && python3 -m http.server 8790 --bind 127.0.0.1 >/dev/null 2>&1 & echo $! > /tmp/bm-items.pid)
sleep 1
(cd $H/shadcn && rm -rf src/components && for f in items/*.json; do npx --yes shadcn@${SHADCN:-4.23.1} add "http://127.0.0.1:8790/$(basename $f)" --yes --overwrite --silent; done)
kill "$(cat /tmp/bm-items.pid)" 2>/dev/null || true
# shadcn adds lucide-react and utils for some styles; the items need neither
ls $H/shadcn/src/components/ui

for t in react-tailwind react-css shadcn; do
  echo "== build $t"
  (cd $H/$t && npm run build)
done
mkdir -p $H/html-dist && cp $H/html/*.html $H/html-dist/
echo "every export built"
