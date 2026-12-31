#!/bin/bash
# Assemble the Worker bundle in cloudflare/src from the repo (index.html, assets, functions/) — then: npx wrangler deploy
set -e
W="$(cd "$(dirname "$0")" && pwd)"; R="${REPO:-$(cd "$W/.." && pwd)}"
cd "$W" && rm -rf src && mkdir -p src/static/assets
cp "$R/index.html" src/static/ && cp "$R/news.json" src/static/news.json.txt && cp "$R/manifest.webmanifest" src/static/manifest.webmanifest.txt && cp "$R/sw.js" src/static/sw.js.txt && cp "$R"/assets/* src/static/assets/
cp "$R/functions/_lib.js" src/lib.js
for f in news publish setup vid; do sed -e "s#'../_lib.js'#'./lib.js'#" "$R/functions/api/$f.js" > "src/$f.js"; done
sed -e "s#'../_lib.js'#'./lib.js'#" "$R/functions/api/img/[id].js" > src/img.js
cp "$W/extra.js" src/extra.js
cp "$W/main.js" src/main.js
echo "built $W/src"
