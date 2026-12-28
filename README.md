# جیرفت گزارش

سایت خبری جیرفت و جنوب کرمان روی GitHub Pages.

- `index.html`: صفحهٔ اصلی، صفحه‌های بخش‌ها (`?page=...`) و میز تحریریه (`?admin=1`)
- `news.json`: فهرست خبرهای منتشرشده
- `assets/`: لوگو، تصاویر و فونت وزیرمتن (OFL)

نسخهٔ طراحی قبلی در شاخهٔ `backup-old-design` نگه داشته شده است.

## نسخهٔ Cloudflare (انتشار یک‌کلیکی)

- نشانی: https://jiroftgozaresh.emadmir13680.workers.dev
- پوشهٔ `functions/` منطق API است (خبرها، انتشار با رمز تحریریه، عکس‌ها در KV).
- پوشهٔ `cloudflare/` همان را به شکل یک Worker بسته‌بندی می‌کند (`build.sh` سپس `wrangler deploy`).
- روی GitHub Pages سایت همچنان از `news.json` می‌خواند و انتشار مستقیم فقط در نسخهٔ Cloudflare کار می‌کند.
