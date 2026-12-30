#!/bin/bash
set -e
cd /workspace/work/cf/worker && rm -rf src && mkdir -p src/static/assets
R=/workspace/work/repo
cp $R/index.html src/static/ && cp $R/news.json src/static/news.json.txt && cp $R/manifest.webmanifest src/static/manifest.webmanifest.txt && cp $R/sw.js src/static/sw.js.txt && cp $R/assets/* src/static/assets/
cp $R/functions/_lib.js src/lib.js
sed -e "s#'../_lib.js'#'./lib.js'#" $R/functions/api/news.js > src/news.js
sed -e "s#'../_lib.js'#'./lib.js'#" $R/functions/api/publish.js > src/publish.js
sed -e "s#'../_lib.js'#'./lib.js'#" $R/functions/api/setup.js > src/setup.js
sed -e "s#'../_lib.js'#'./lib.js'#" "$R/functions/api/img/[id].js" > src/img.js
sed -e "s#'../_lib.js'#'./lib.js'#" $R/functions/api/vid.js > src/vid.js
cp extra.js src/extra.js
cp main.js src/main.js
