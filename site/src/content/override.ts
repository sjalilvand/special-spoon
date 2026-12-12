// فاز ۸۴ — لایهٔ بازنویسی محتوای سایت از پنل ادمین (ویرایشگر صفحات عمومی)
//
// گردش کار:
// ۱) اپ با متن‌های پیش‌فرض (همین فایل‌ها) رندر می‌شود — اولین رنگ‌آمیزی سریع،
//    حتی اگر API در دسترس نباشد؛
// ۲) روی همان، سندهای «منتشرشده» از GET /api/v1/site-content/public واکشی و
//    در جا (mutate) روی اشیاء ماژول اعمال می‌شود؛ چون همهٔ کامپوننت‌ها به همین
//    اشیاء ارجاع دارند، یک re-render کافی است تا متن‌های ویرایش‌شده دیده شوند؛
// ۳) اگر API در دسترس نبود یا سندی منتشر نشده بود، هیچ اتفاقی نمی‌افتد —
//    یعنی سایت همیشه حداقل با متن‌های پیش‌فرض کامل است.
import { getAllSiteDocs, type Lang } from "../i18n";

type Doc = Record<string, unknown>;

// فاز ۸۵: کلیدهای «clinics» و «specialist» هم به ویرایشگر پیوستند
// فاز ۱۰۵: «general» = تنظیمات عمومی سایت (برند، تماس، شبکه‌های اجتماعی، فوتر)
// — آخر فهرست است تا فیلدهای مشترک، مقادیر سند صفحه‌ها را نهایی تعیین کنند
export const CONTENT_PAGE_KEYS = ["home", "psycho", "payment-rules", "clinics", "specialist", "general"] as const;
export type ContentPageKey = (typeof CONTENT_PAGE_KEYS)[number];

const LANGS: Lang[] = ["fa", "en", "ar", "ru"];

/** فاز ۱۲۰ — هدف‌های همهٔ زبان‌ها؛ سند منتشرشدهٔ ادمین باید در همهٔ زبان‌ها دیده شود
 *  (رفع باگ بای‌پس زبان: پیش‌تر فقط پک فارسی به‌روز می‌شد و بازدیدکننده‌ای که
 *  زبانش en/ar/ru بود هرگز ویرایش‌های ادمین — از جمله صفحهٔ روان فردی — را نمی‌دید) */
function allTargets(key: ContentPageKey): Doc[] {
  const docs = getAllSiteDocs();
  const out: Doc[] = [];
  for (const lang of LANGS) {
    const pack = docs[lang] as unknown as Record<string, Doc>;
    const doc = pack[key === "payment-rules" ? "payRules" : key];
    if (doc) out.push(doc as unknown as Doc);
  }
  return out;
}

function isPlainObject(v: unknown): v is Doc {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** اعمال سند منتشرشده روی شیء هدف — در جا، تا ارجاع مشترک حفظ شود */
function applyInPlace(target: Doc, over: Doc, depth = 0): boolean {
  let changed = false;
  for (const key of Object.keys(over)) {
    const nv = over[key];
    const cv = target[key];
    if (isPlainObject(nv) && isPlainObject(cv) && depth < 4) {
      changed = applyInPlace(cv, nv, depth + 1) || changed;
    } else if (JSON.stringify(cv) !== JSON.stringify(nv)) {
      // کلون کامل تا هیچ ارجاعی از سند DB داخل اپ باقی نماند
      target[key] = JSON.parse(JSON.stringify(nv));
      changed = true;
    }
  }
  return changed;
}

let appliedOnce = false;
let appliedChanged = false;

/** واکشی سندهای منتشرشده و اعمال روی محتوای پیش‌فرض — خطا بی‌صدا (fallback) */
export async function fetchAndApplySiteContent(): Promise<boolean> {
  try {
    const r = await fetch("/api/v1/site-content/public", { cache: "no-store" });
    if (!r.ok) return false;
    const data = (await r.json()) as Record<string, Doc | null>;
    let changed = false;
    for (const key of CONTENT_PAGE_KEYS) {
      const doc = data?.[key];
      if (doc && typeof doc === "object" && !Array.isArray(doc)) {
        for (const target of allTargets(key)) {
          changed = applyInPlace(target, doc) || changed;
        }
      }
    }
    // فاز ۱۰۵ — فیلدهای مشترک سند general باید روی texts هم بنشینند تا
    // Header/فوتر که مستقیم از texts می‌خوانند همان مقادیر را ببینند
    const g = data?.["general"];
    if (g && typeof g === "object" && !Array.isArray(g)) {
      const doc = g as Doc;
      const textPacks = getAllSiteDocs() as unknown as Record<Lang, { texts: Doc }>;
      for (const lang of LANGS) {
        const tx = textPacks[lang]?.texts as unknown as Doc;
        if (!tx || typeof tx !== "object") continue;
        if (typeof doc.brand === "string") tx.brand = doc.brand;
        if (typeof doc.brandSub === "string") tx.brandSub = doc.brandSub;
        if (typeof doc.topbar === "string") tx.topbar = doc.topbar;
        const footer = tx.footer as Doc | undefined;
        if (footer && typeof footer === "object") {
          if (typeof doc.phone === "string") footer.phone = doc.phone;
          if (typeof doc.address === "string") footer.address = doc.address;
          if (typeof doc.hours === "string") footer.hours = doc.hours;
        }
      }
    }
    appliedOnce = true;
    appliedChanged = changed;
    return changed;
  } catch {
    // API در دسترس نیست — سایت با متن‌های پیش‌فرض ادامه می‌دهد
    return false;
  }
}

/** آیا حداقل یک‌بار واکشی انجام شده است؟ (برای تشخیص اتمام لود در تست‌ها) */
export function siteContentLoaded(): boolean {
  return appliedOnce;
}

/** آیا واکشیِ آخر تغییری در محتوا داد؟ */
export function siteContentChanged(): boolean {
  return appliedChanged;
}
