# جیرفت گزارش — jiroftgozaresh.ir

سایت خبری جیرفت و جنوب کرمان. سایت زنده روی یک Cloudflare Worker اجرا می‌شود و از راه ArvanCloud به بازدیدکننده‌ها می‌رسد.

**پیش از هر تغییری [HANDOVER.md](HANDOVER.md) را بخوانید** (معماری، ساخت و انتشار، قانون نسخه‌گذاری sw.js، بازیابی اضطراری).

- `index.html`: کل سایت و میز تحریریه (`?admin=1`)
- `functions/` و `cloudflare/`: کد سرور (Worker)؛ ساخت با `cloudflare/build.sh` و انتشار با `npx wrangler deploy`
- `assets/`: لوگو، تصاویر و فونت وزیرمتن (OFL)
- `tests/`: آزمون‌ها

نسخهٔ طراحی قبلی در شاخهٔ `backup-old-design` نگه داشته شده است.
