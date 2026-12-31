#!/bin/bash
# local worker battery (wrangler dev --local, empty local KV/DO). usage: srvtest.sh
cd "$(dirname "$0")/../cloudflare" && bash build.sh >/dev/null
rm -rf .wrangler/state
npx wrangler dev --local --port 8799 --var SETUP_CODE:testcode123 > /tmp/wd.log 2>&1 &
WP=$!
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:8799/robots.txt && break; sleep 1; done
B=http://127.0.0.1:8799
c(){ printf '%-48s ' "$1"; shift; curl -s -m 15 -w ' [%{http_code} %{content_type}]' "$@" | head -c 260; echo; }
c "setup GET" $B/api/setup
c "setup bad code" -X POST -d '{"newPassword":"abcdefgh12","code":"x"}' $B/api/setup
c "setup ok" -X POST -d '{"newPassword":"emad\u0001pass12345","code":"testcode123"}' $B/api/setup
c "null body comment" -X POST -d 'null' $B/api/comment
c "array body" -X POST -d '[1]' $B/api/view
c "bad json" -X POST -d '{x' $B/api/vote
c "huge CL" -X POST -H 'content-length: 99999999' --data-binary @/dev/null $B/api/comment
python3 -c "print('{\"id\":\"a\",\"text\":\"'+'x'*9000+'\"}')" > /tmp/big.json
c "oversized comment" -X POST --data-binary @/tmp/big.json $B/api/comment
c "comment unknown story" -X POST -d '{"id":"nope-123","text":"<img src=x onerror=alert(1)>"}' $B/api/comment
c "view unknown story" -X POST -d '{"id":"nope-123"}' $B/api/view
c "vote unknown" -X POST -d '{"id":"nope-123","opt":0}' $B/api/vote
c "vote opt string" -X POST -d '{"id":"nope-123","opt":"0"}' $B/api/vote
c "GET publish" $B/api/publish
c "PUT setup" -X PUT $B/api/setup
c "unknown api" $B/api/zzz
c "img traversal" "$B/api/img/..%2f..%2fadmin"
c "img bad" $B/api/img/abc
c "img missing" $B/api/img/abcdef-123456
for i in 1 2 3 4 5 6 7 8 9; do curl -m 20 -s -o /dev/null -X POST -d '{"password":"wrong","action":"check"}' $B/api/admin & P="$P $!"; done; wait $P
c "admin after 9 wrong" -X POST -d '{"password":"emad\u0001pass12345","action":"check"}' $B/api/admin
c "admin other ip ok" -X POST -H 'cf-connecting-ip: 5.6.7.8' -d '{"password":"emad\u0001pass12345","action":"check"}' $B/api/admin
c "spoof ar-real-ip bypass?" -X POST -H 'ar-real-ip: 1.1.1.1' -d '{"password":"emad\u0001pass12345","action":"check"}' $B/api/admin
c "publish bad id" -X POST -H 'cf-connecting-ip: 5.6.7.8' -d '{"password":"emad\u0001pass12345","items":[{"id":"\"><x","title":"t","body":"b","stamp":"2026-12-29T10:00:00Z"}],"base":[]}' $B/api/publish
c "publish dup id" -X POST -H 'cf-connecting-ip: 5.6.7.8' -d '{"password":"emad\u0001pass12345","items":[{"id":"aa","title":"t","body":"b","stamp":"2026-12-29T10:00:00Z"},{"id":"aa","title":"t","body":"b","stamp":"2026-12-29T10:00:00Z"}],"base":[]}' $B/api/publish
BASE=$(curl -s $B/api/news)
c "publish ok" -X POST -H 'cf-connecting-ip: 5.6.7.8' -d "{\"password\":\"emad\u0001pass12345\",\"items\":[{\"id\":\"story-1\",\"title\":\"T <b>\",\"body\":\"b\u0001ody\",\"stamp\":\"2026-12-29T10:00:00Z\",\"poll\":\"{\\\"q\\\":\\\"q\\\",\\\"opts\\\":[\\\"a\\\",\\\"b\\\"]}\"}],\"base\":$BASE}" $B/api/publish
c "publish stale base" -X POST -H 'cf-connecting-ip: 5.6.7.8' -d '{"password":"emad\u0001pass12345","items":[],"base":[]}' $B/api/publish
c "view ok" -X POST -d '{"id":"story-1"}' $B/api/view
c "vote opt 5 (2 opts)" -X POST -d '{"id":"story-1","opt":5}' $B/api/vote
c "vote ok" -X POST -d '{"id":"story-1","opt":1,"device":"d1"}' $B/api/vote
c "vote again" -X POST -d '{"id":"story-1","opt":0,"device":"d1"}' $B/api/vote
for i in $(seq 2 30); do curl -s -o /dev/null -X POST -d "{\"id\":\"story-1\",\"opt\":0,\"device\":\"d$i\"}" $B/api/vote; done
c "vote 31st device same ip" -X POST -d '{"id":"story-1","opt":0,"device":"dx"}' $B/api/vote
c "comment ok" -X POST -d '{"id":"story-1","name":"<script>","text":"سلام \u202e test"}' $B/api/comment
c "rss" $B/rss.xml
c "sitemap" $B/sitemap.xml
c "q noindex" "$B/?q=test" -o /tmp/q.html; grep -o '<meta name="robots"[^>]*>' /tmp/q.html
curl -s -D /tmp/h.txt -o /dev/null "$B/?news=story-1"; grep -iE 'content-security|strict|x-frame|referrer|cache-control' /tmp/h.txt
curl -s -D - -o /dev/null $B/api/news | grep -iE 'cache|robots'
curl -s -D - -o /dev/null $B/nope | grep -iE 'HTTP|cache'
kill $WP; sleep 1; pkill workerd; true
grep -iE 'error|exception' /tmp/wd.log | head -10
