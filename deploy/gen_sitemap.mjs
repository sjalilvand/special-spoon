// فاز ۱۰۱ — نقشهٔ سایت پویا (بند WEB-04 سند تحویل و پذیرش فنی)
//
// بخشی از `npm run build` در site است (بعد از vite build اجرا می‌شود) و
// site/dist/sitemap.xml را می‌سازد: مسیرهای ثابت عمومی + پروفایل مشاوران
// (/specialist/{id} از GET /api/v1/public/counselors) + دوره‌های منتشرشدهٔ
// آکادمی (/academy/c/{slug} از GET /api/v1/academy/courses).
// اگر API در لحظهٔ build در دسترس نبود (مثلاً نخستین setup پیش از راه‌اندازی
// API)، با همان مسیرهای ثابت می‌نویسد — fail-soft: بیلد هرگز به‌خاطر این
// اسکریپت نمی‌شکند و robots.txt همچنان نشانی sitemap را اعلام می‌کند.
import { writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const BASE = (process.env.PUBLIC_SITE_URL || "https://rosedoctor.ir").replace(/\/+$/, "");
const API = (process.env.PUBLIC_API_URL || "http://127.0.0.1:8000/api/v1").replace(/\/+$/, "");
const DIST = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "site", "dist");
const TODAY = new Date().toISOString().slice(0, 10);

const staticPaths = [
  ["/", "weekly", "1.0"],
  ["/booking", "weekly", "0.9"],
  ["/tests", "weekly", "0.9"], // سئو v2.2: فروشگاه آزمون‌ها — صفحهٔ تجاری کلیدی از sitemap جا مانده بود
  ["/clinics", "monthly", "0.8"],
  ["/academy", "monthly", "0.7"], // سئو v2.2: /services/psychotherapy حذف شد — روت ناموجود با محتوای تکراری خانه
  ["/farakhan", "daily", "0.8"],
  ["/payment-rules", "yearly", "0.4"],
];

async function fetchJson(url, timeoutMs = 5000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal, headers: { Accept: "application/json" } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

function itemsOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.items)) return payload.items;
  return [];
}

const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

let urls = staticPaths.map(([p, freq, pri]) => ({ loc: `${BASE}${p}`, freq, pri }));
let dynamicCount = 0;
try {
  const counselors = itemsOf(await fetchJson(`${API}/public/counselors`));
  for (const c of counselors) {
    if (c && c.id) {
      urls.push({ loc: `${BASE}/specialist/${encodeURIComponent(c.id)}`, freq: "monthly", pri: "0.6" });
      dynamicCount += 1;
    }
  }
  const courses = itemsOf(await fetchJson(`${API}/academy/courses`));
  for (const c of courses) {
    if (c && c.slug) {
      urls.push({ loc: `${BASE}/academy/c/${encodeURIComponent(c.slug)}`, freq: "weekly", pri: "0.6" });
      dynamicCount += 1;
    }
  }
} catch (e) {
  console.warn(`[gen_sitemap] API در دسترس نبود؛ نقشهٔ ثابت نوشته می‌شود (${e?.message || e})`);
}

const xml =
  `<?xml version="1.0" encoding="UTF-8"?>\n` +
  `<!-- فاز ۱۰۱ — تولید خودکار پس از build توسط deploy/gen_sitemap.mjs؛ دستی ویرایش نکنید -->\n` +
  `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
  urls.map((u) => `  <url><loc>${esc(u.loc)}</loc><lastmod>${TODAY}</lastmod><changefreq>${u.freq}</changefreq><priority>${u.pri}</priority></url>`).join("\n") +
  `\n</urlset>\n`;

await mkdir(DIST, { recursive: true });
await writeFile(path.join(DIST, "sitemap.xml"), xml, "utf8");
console.log(`[gen_sitemap] sitemap.xml ساخته شد: ${urls.length} نشانی (${dynamicCount} نشانی پویا)`);
