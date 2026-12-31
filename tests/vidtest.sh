#!/bin/bash
# local end-to-end test of video upload/serve/GC (wrangler dev --local, fresh KV/DO). usage: vidtest.sh [keep]
cd "$(dirname "$0")/../cloudflare" && bash build.sh >/dev/null
pkill workerd 2>/dev/null; rm -rf .wrangler/state
setsid nohup npx wrangler dev --local --port 8799 --var SETUP_CODE:testcode123 > /tmp/wd.log 2>&1 &
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:8799/robots.txt && break; sleep 1; done
B=http://127.0.0.1:8799; PW='emad\u0001pass12345'; F=${F:-/tmp/t.mp4}; T=${T:-video/mp4}
j(){ python3 -c "import json,sys;d=json.load(sys.stdin);print(d$1)"; }
curl -s -X POST -d "{\"newPassword\":\"$PW\",\"code\":\"testcode123\"}" $B/api/setup; echo
SIZE=$(stat -c %s $F)
echo "init bad pw: $(curl -s -X POST -d "{\"password\":\"x\",\"action\":\"init\",\"type\":\"$T\",\"size\":$SIZE}" $B/api/vid)"
echo "init too big: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"init\",\"type\":\"video/mp4\",\"size\":70000000}" $B/api/vid)"
echo "init bad type: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"init\",\"type\":\"video/avi\",\"size\":5000}" $B/api/vid)"
INIT=$(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"init\",\"type\":\"$T\",\"size\":$SIZE}" $B/api/vid); echo "init: $INIT"
ID=$(echo "$INIT"|j "['id']"); TOK=$(echo "$INIT"|j "['token']"); CH=$(echo "$INIT"|j "['chunk']"); CNT=$(echo "$INIT"|j "['count']")
echo "chunk wrong token: $(head -c $CH $F | curl -s -X PUT -H 'x-vid-token: nope' --data-binary @- $B/api/vid/$ID/0)"
echo "chunk wrong size: $(head -c 1000 $F | curl -s -X PUT -H "x-vid-token: $TOK" --data-binary @- $B/api/vid/$ID/0)"
echo "GET before done: $(curl -s -o /dev/null -w '%{http_code}' $B/api/vid/$ID)"
for n in $(seq 0 $((CNT-1))); do dd if=$F bs=$CH skip=$n count=1 status=none > /tmp/ch.bin; echo "chunk $n: $(curl -s -X PUT -H "x-vid-token: $TOK" -H 'content-type: application/octet-stream' --data-binary @/tmp/ch.bin $B/api/vid/$ID/$n)"; done
echo "done: $(curl -s -X POST -H "x-vid-token: $TOK" $B/api/vid/$ID/done)"
echo "done again: $(curl -s -X POST -H "x-vid-token: $TOK" $B/api/vid/$ID/done)"
curl -s -D /tmp/vh.txt -o /tmp/full.bin $B/api/vid/$ID; grep -iE '^HTTP|content-(type|length|range)|accept-ranges|cache-control|etag' /tmp/vh.txt
cmp /tmp/full.bin $F && echo "FULL BODY IDENTICAL ($SIZE bytes)"
echo "HEAD: $(curl -s -I $B/api/vid/$ID | grep -iE '^HTTP|content-length' | tr -d '\r' | tr '\n' ' ')"
echo "range 0-1: $(curl -s -D - -o /tmp/r.bin -H 'Range: bytes=0-1' $B/api/vid/$ID | grep -iE '^HTTP|content-range|content-length' | tr -d '\r' | tr '\n' ' ') $(xxd -p /tmp/r.bin)"
S=$((CH-100)); E=$((CH+99))
curl -s -o /tmp/r.bin -H "Range: bytes=$S-$E" $B/api/vid/$ID; dd if=$F bs=1 skip=$S count=200 status=none | cmp - /tmp/r.bin && echo "range across chunk boundary $S-$E OK"
curl -s -o /tmp/r.bin -H "Range: bytes=$((SIZE-500))-" $B/api/vid/$ID; tail -c 500 $F | cmp - /tmp/r.bin && echo "open-ended tail range OK"
curl -s -o /tmp/r.bin -H "Range: bytes=-300" $B/api/vid/$ID; tail -c 300 $F | cmp - /tmp/r.bin && echo "suffix range OK"
echo "range past end: $(curl -s -o /dev/null -w '%{http_code}' -H "Range: bytes=$((SIZE+10))-" $B/api/vid/$ID)"
echo "if-none-match: $(curl -s -o /dev/null -w '%{http_code}' -H "If-None-Match: \"$ID\"" $B/api/vid/$ID)"
echo "unknown id: $(curl -s -o /dev/null -w '%{http_code}' $B/api/vid/v00000000000000000000)"
echo "storage: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"storage\"}" $B/api/admin)"
# publish a story with this video
BASE=$(curl -s $B/api/news)
echo "publish w/ video: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"items\":[{\"id\":\"vstory\",\"title\":\"خبر ویدیویی\",\"body\":\"متن\",\"stamp\":\"2026-12-30T10:00:00Z\",\"section\":\"اجتماعی\",\"vfile\":\"/api/vid/$ID\"}],\"base\":$BASE}" $B/api/publish | head -c 300)"
echo "publish w/ unknown video: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"items\":[{\"id\":\"vstory2\",\"title\":\"x\",\"body\":\"y\",\"stamp\":\"2026-12-30T10:00:00Z\",\"vfile\":\"/api/vid/v11111111111111111111\"}],\"base\":$(curl -s $B/api/news)}" $B/api/publish | head -c 300)"
echo "del while live: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"del\",\"id\":\"$ID\"}" $B/api/vid)"
echo "ssr VideoObject: $(curl -s "$B/?news=vstory" | grep -o '"VideoObject"[^}]*' | head -c 200)"
if [ "$1" = "keep" ]; then echo "KEEP running on $B (id $ID)"; exit 0; fi
# second upload, abandoned (never done) + replace: publish story without video -> GC deletes the first video
I2=$(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"init\",\"type\":\"video/webm\",\"size\":429947}" $B/api/vid); ID2=$(echo "$I2"|j "['id']")
echo "del unfinished upload: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"del\",\"id\":\"$ID2\"}" $B/api/vid)"
echo "publish removing video: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"items\":[{\"id\":\"vstory\",\"title\":\"خبر ویدیویی\",\"body\":\"متن\",\"stamp\":\"2026-12-30T10:00:00Z\",\"section\":\"اجتماعی\"}],\"base\":$(curl -s $B/api/news)}" $B/api/publish | head -c 200)"
sleep 1; echo "GET after removal: $(curl -s -o /dev/null -w '%{http_code}' $B/api/vid/$ID)"
echo "storage after: $(curl -s -X POST -H 'cf-connecting-ip: 9.9.9.9' -d "{\"password\":\"$PW\",\"action\":\"storage\"}" $B/api/admin)"
pkill workerd; grep -iE 'error|exception' /tmp/wd.log | head -5
