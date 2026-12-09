import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { tokenStore, sessionFlag } from "../auth/tokenStore";
import { endImpersonation, readImpersonation } from "../auth/impersonation";

/**
 * فاز ۳۹ - مهاجرت فرانت‌اند به قرارداد ADR-03 (/api/v2):
 *
 * سیم (wire) نسخه v2 پاسخ‌ها را در پاکت استاندارد
 *   موفقیت: {"data": ..., "meta": {...}, "errors": null}
 *   خطا:    {"data": null, "meta": {...}, "errors": [{code, message, details?}]}
 * برمی‌گرداند. این ماژول تنها نقطه سازگاری (adapter) بین سیم v2 و شکل مصرف
 * داخلی برنامه است:
 *
 * - interceptor موفقیت، `res.data` را به payload واقعی (data) می‌کاهد و
 *   `meta` پاکت را روی `res.meta` (augmentation تایپ axios) در دسترس می‌گذارد؛
 * - پاسخ‌های صفحه‌بندی‌شده، اطلاعات total/page/... را در `res.meta.pagination`
 *   دارند — helper `paginationOf` برای بازچینی شکل‌های Paged در لایه api؛
 * - پاسخ‌های غیر JSON (دانلود فایل B39، blob قالب import) دست‌نخورده عبور
 *   می‌کنند؛
 * - `errDetail` خطا را از `errors[0].message` پاکت می‌خواند و شکل قدیمی
 *   `{detail}` را هم به‌عنوان fallback پشتیبانی می‌کند.
 */

export interface EnvelopeMeta {
  request_id: string;
  timestamp: string;
  version: string;
  duration_ms: number;
  idempotency_key?: string;
  pagination?: Record<string, unknown>;
}

interface EnvelopeBody {
  data: unknown;
  meta?: EnvelopeMeta;
  errors: unknown;
}

declare module "axios" {
  export interface AxiosResponse<T = any, D = any> {
    /** متادیتای پاکت v2 (ADR-03) — پس از گشودن پاکت در interceptor */
    meta?: EnvelopeMeta;
  }
}

function isEnvelope(x: unknown): x is EnvelopeBody {
  return (
    typeof x === "object" &&
    x !== null &&
    "data" in x &&
    "meta" in x &&
    "errors" in x &&
    typeof (x as EnvelopeBody).meta === "object" &&
    (x as EnvelopeBody).meta !== null &&
    typeof (x as EnvelopeBody).meta!.version === "string"
  );
}

/** اطلاعات صفحه‌بندی پاسخ‌های فهرست v2 ({items,...} → data + meta.pagination) */
export function paginationOf(res: AxiosResponse): Record<string, unknown> {
  return res.meta?.pagination ?? {};
}

/** فاز ۷۰ ب — خواندن اقلام فهرست از پاسخ v2 به شکلی همیشه-درست.
 *
 * پاکت v2 پاسخ‌های «فهرست صفحه‌بندی‌شده» ({items, total/page/...}) را می‌شکند:
 * اقلام → آرایهٔ برهنه در `data` و بقیهٔ کلیدها → `meta.pagination`؛ ولی
 * پاسخ‌های {items:[...]} بدون نشانگر صفحه‌بندی دست‌نخورده می‌مانند.
 * خواندن کورکورانهٔ `data.items` در حالت اول undefined می‌دهد و react-query
 * با «Query data cannot be undefined» صفحه را به «خطای نامشخص رخ داد»
 * می‌برد (عارضهٔ میدانی صفحات فاز ۷۰). این هلپر هر دو شکل را پوشش می‌دهد.
 */
export function itemsOf<T>(res: AxiosResponse): T[] {
  const d = res.data as unknown;
  if (Array.isArray(d)) return d as T[];
  if (d && typeof d === "object" && Array.isArray((d as { items?: unknown }).items)) {
    return (d as { items: T[] }).items;
  }
  return [];
}

function unwrapEnvelope(res: AxiosResponse): AxiosResponse {
  const rt = res.config.responseType;
  if (rt && rt !== "json" && rt !== "text") return res; // blob/arraybuffer — دانلود B39
  if (isEnvelope(res.data)) {
    const envelope = res.data as EnvelopeBody;
    res.data = envelope.data;
    res.meta = envelope.meta;
  }
  return res;
}

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL ?? "/api/v2",
  withCredentials: true,
});

// ---------------------------------------------------------------- فاز ۱۱۴ — مقاوم‌سازی شبکه
// عارضهٔ میدانی: خطای مقطعی ERR_NETWORK در مسیر اینترنت سرور (CDN/فایروال هاستینگ).
// لایهٔ سوم دفاع: سوییچ خودکار و پایدار به پورت جایگزین ۸۰۸۰ پس از اولین موفقیت آن.
const ALT_FLAG = "rosepsy_api_alt_port";

function alternateBase(): string | null {
  if (typeof window === "undefined") return null;
  if (window.location.protocol !== "http:" && window.location.protocol !== "https:") return null;
  const host = window.location.hostname;
  if (!host || host === "localhost" || host === "127.0.0.1") return null;
  const base = import.meta.env.VITE_API_BASE_URL ?? "/api/v2";
  // فقط وقتی base نسبی است (همان مبدأ) جابه‌جایی پورت معنا دارد
  if (!base.startsWith("/")) return null;
  return `${window.location.protocol}//${host}:8080${base}`;
}

function altFlagSet(): boolean {
  try { return sessionStorage.getItem(ALT_FLAG) === "1"; } catch { return false; }
}

function setAltFlag(on: boolean): void {
  try { if (on) sessionStorage.setItem(ALT_FLAG, "1"); else sessionStorage.removeItem(ALT_FLAG); } catch { /* noop */ }
}

apiClient.interceptors.request.use((config) => {
  if (tokenStore.accessToken) {
    config.headers.Authorization = `Bearer ${tokenStore.accessToken}`;
  }
  // سوییچ پایدار به پورت جایگزین پس از اولین موفقیت آن
  if (altFlagSet()) {
    const base = import.meta.env.VITE_API_BASE_URL ?? "/api/v2";
    const url = typeof config.url === "string" ? config.url : "";
    if (base.startsWith("/") && url.startsWith("/") && window.location.hostname) {
      config.baseURL = `${window.location.protocol}//${window.location.hostname}:8080${base}`;
    }
  }
  return config;
});

const NO_REFRESH_PATHS = ["/auth/login", "/auth/refresh", "/auth/activate"];

// فاز ۴۵: base پنل (Docker: /panel؛ dev: /) — ریدایرکت ۴۰۱ باید داخل خود پنل بماند؛
// ریدایرکت به "/login" مطلق، صفحه index سایت را در /login سرو می‌کرد و router سایت
// (fallback to /) کاربر را به صفحه اصلی سایت پرت می‌کرد — باگ «خروج فوری از پنل».
const ROUTER_BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

let refreshPromise: Promise<string | null> | null = null;

async function callRefresh(): Promise<string | null> {
  try {
    const res = await axios.post(`${apiClient.defaults.baseURL}/auth/refresh`, {}, { withCredentials: true });
    const payload = isEnvelope(res.data) ? res.data.data : res.data;
    return (payload as { access_token?: string })?.access_token ?? null;
  } catch {
    return null;
  }
}

/** فاز ۵۲: توضمن وجود access token (برای WebSocket چت) — در صورت نبود، refresh می‌زند */
export async function ensureAccessToken(): Promise<string | null> {
  if (!tokenStore.accessToken) {
    // فاز ۶۰: بازگردانی توکن مشاهده (impersonation) پس از reload ماژول
    const imp = readImpersonation();
    if (imp) tokenStore.accessToken = imp.token;
  }
  if (tokenStore.accessToken) return tokenStore.accessToken;
  // فاز ۶۰: در حالت مشاهده هرگز refresh نمی‌زنیم — کوکی refresh متعلق به
  // مدیر است و refresh زدن ناخواسته مدیر را به داخل نشست مشاهده می‌آورد.
  if (readImpersonation()) return null;
  const fresh = await callRefresh();
  if (fresh) tokenStore.accessToken = fresh;
  return fresh;
}

/** فاز ۶۰: خروج خودکار از حالت مشاهده در 401 (انقضای توکن/تغییر حساس حساب) */
function exitImpersonationAndReload(): void {
  const info = readImpersonation();
  endImpersonation();
  tokenStore.accessToken = null;
  window.location.href = info?.returnPath ?? `${ROUTER_BASE}/users`;
}

apiClient.interceptors.response.use(unwrapEnvelope, async (error: AxiosError) => {
  const original = error.config as (InternalAxiosRequestConfig & {
    _retry?: boolean; _netTries?: number; _altTried?: boolean; _idem?: boolean;
  }) | undefined;
  const url = original?.url ?? "";

  // فاز ۱۱۴ — خطاهای مقطعی شبکه (ERR_NETWORK/ERR_CONNECTION_RESET و…): سه لایهٔ دفاع
  // ۱) GET تا ۳ تلاش با تأخیر فزاینده؛ PUT/PATCH یک تلاش (به‌روزرسانی idempotent)؛
  // POST/DELETE فقط با نشان idempotent (backend گارد ۴۰۹ دارد)؛
  // ۲+۳) سوییچ خودکار به پورت جایگزین ۸۰۸۰ (همان سرور؛ مسیر اینترنت موازی).
  const networkCodes = ["ERR_NETWORK", "ERR_CONNECTION_RESET", "ERR_CONNECTION_ABORTED", "ERR_EMPTY_RESPONSE", "ECONNABORTED", "ECONNRESET"];
  const isNetworkDrop = !error.response && original && networkCodes.includes(error.code ?? "");
  if (isNetworkDrop && original) {
    const method = (original.method ?? "get").toLowerCase();
    const tries = (original._netTries ?? 0) + 1;
    const maxTries = method === "get" ? 3 : (method === "put" || method === "patch" || original._idem) ? 2 : 1;
    if (tries < maxTries) {
      original._netTries = tries;
      await new Promise((r) => setTimeout(r, tries === 1 ? 600 : 1500));
      return apiClient(original);
    }
    if (!original._altTried) {
      const altBase = alternateBase();
      if (altBase && url.startsWith("/")) {
        original._altTried = true;
        original._netTries = 0;
        original.baseURL = altBase;
        try {
          const res = await apiClient(original);
          setAltFlag(true); // این مسیر کار می‌کند — ادامهٔ نشست از همین مسیر
          return res;
        } catch (altErr) {
          setAltFlag(false); // پورت جایگزین هم قطع است — مسیر اصلی سر جایش
          throw altErr;
        }
      }
    }
  }

  // فاز ۶۰: در حالت مشاهده (impersonation) با 401 هرگز refresh نمی‌زنیم —
  // کوکی refresh متعلق به مدیر است؛ خروج تمیز از حالت مشاهده به حساب مدیر.
  const impersonating = !!readImpersonation();
  if (error.response?.status === 401 && impersonating) {
    exitImpersonationAndReload();
    return Promise.reject(error);
  }

  // فاز ۱۱۷ — WAF/CDN پارس‌پک گاهی درخواست‌های مجاز را با ۴۰۳ و صفحهٔ HTML
  // «Upstream Error» مسدود می‌کند (مثلاً فهرست سازمان‌ها در دیالوگ تشکیل پرونده).
  // تشخیص: بدنهٔ HTML با عبارت Upstream Error → یک تلاش دوباره با تأخیر.
  const wafBody =
    error.response?.status === 403 &&
    typeof error.response?.data === "string" &&
    (error.response.data as string).includes("Upstream Error");
  if (
    wafBody &&
    original &&
    !original._retry &&
    (original._netTries ?? 0) < 2
  ) {
    original._retry = true;
    original._netTries = (original._netTries ?? 0) + 1;
    await new Promise((r) => setTimeout(r, 900));
    return apiClient(original);
  }

  const shouldTryRefresh =
    error.response?.status === 401 &&
    original &&
    !original._retry &&
    !NO_REFRESH_PATHS.some((p) => url.includes(p));

  if (shouldTryRefresh) {
    original!._retry = true;
    refreshPromise = refreshPromise ?? callRefresh();
    const newToken = await refreshPromise;
    refreshPromise = null;
    if (newToken) {
      tokenStore.accessToken = newToken;
      return apiClient(original!);
    }
    tokenStore.accessToken = null;
    sessionFlag.clear(); // فاز ۷۱: نشست تمام شد — دفعهٔ بعد پروب /auth/me زده نشود (بدون 401 کنسول)
    if (!window.location.pathname.startsWith(`${ROUTER_BASE}/login`)) {
      window.location.href = `${ROUTER_BASE}/login`;
    }
  }
  return Promise.reject(error);
});

/** پیام فارسی پیش‌فرض بر پایهٔ کد وضعیت HTTP (فاز ۱۱۳ — پرهیز از «خطای نامشخص») */
function statusFallback(status: number | undefined): string {
  switch (status) {
    case 400:
      return "درخواست نامعتبر است — داده‌های ورودی را بررسی کنید";
    case 401:
      return "نشست شما منقضی یا نامعتبر است — دوباره وارد شوید";
    case 403:
      return "دسترسی لازم برای این عملیات را ندارید (نقش کاربری شما مجاز نیست)";
    case 404:
      return "مورد درخواستی یافت نشد — ممکن است حذف شده یا نشانی اشتباه باشد";
    case 409:
      return "این عملیات با وضعیت فعلی سازگار نیست (احتمالاً قبلاً انجام شده)";
    case 413:
      return "حجم فایل بیش از حد مجاز است";
    case 415:
      return "نوع فایل پشتیبانی نمی‌شود";
    case 422:
      return "داده‌های ارسالی معتبر نیست — فیلدها را بررسی کنید";
    case 429:
      return "تلاش بیش از حد — کمی بعد دوباره امتحان کنید";
    case 503:
      return "سرویس موقتاً در دسترس نیست — ممکن است اسکیمای بانک به‌روز نشده باشد؛ اسکریپت ارتقا را اجرا کنید";
    default:
      if (status && status >= 500) return "خطای داخلی سرور — اگر ادامه یافت با پشتیبانی تماس بگیرید";
      return `خطا در پردازش درخواست (HTTP ${status ?? "?"})`;
  }
}

export function errDetail(e: unknown): string {
  const anyE = e as {
    response?: { data?: unknown; status?: number };
    request?: unknown;
    code?: string;
    message?: string;
    isAxiosError?: boolean;
  };
  const body = anyE?.response?.data;
  const status = anyE?.response?.status;

  // فاز ۱۲۲ — گزارش میدانی: مدیر در «حالت مشاهده» (impersonate) اکشن تغییردهنده
  // می‌زند و ۴۰۳ خام («دسترسی مجاز نیست») گمراه‌کننده است؛ ریشه را همان‌جا توضیح بده
  if (status === 403 && readImpersonation()) {
    return "این عملیات در «حالت مشاهده» مجاز نیست — برای انجام تغییرات، ابتدا از نوار نارنجی بالای صفحه به حساب مدیر برگردید";
  }

  // پاکت v2: errors: [{code, message, details?}]
  if (body && typeof body === "object" && Array.isArray((body as EnvelopeBody).errors)) {
    const errs = ((body as EnvelopeBody).errors ?? []) as { code?: string; message?: string }[];
    const msg = errs
      .map((x) => x.message || x.code || "")
      .filter(Boolean)
      .join(" — ");
    if (msg) return msg;
  }

  // قرارداد v1 (fallback) و پاسخ‌های بدون پاکت
  const d = (body as { detail?: unknown } | undefined)?.detail;
  if (typeof d === "string" && d.trim()) return d;
  if (d && typeof d === "object") {
    const obj = d as { message?: string; errors?: { label?: string; error?: string }[] };
    const errs = (obj.errors ?? [])
      .map((x) => `${x.label ?? ""}: ${x.error ?? ""}`.trim())
      .filter(Boolean);
    const joined = [obj.message, ...errs].filter(Boolean).join(" — ");
    if (joined) return joined;
    // فاز ۱۱۳ — خطاهای خام pydantic (فهرست {loc, msg}) فارسی‌سازی می‌شود
    const val = (d as { loc?: unknown[]; msg?: string } | undefined);
    if (val?.msg) return `دادهٔ ارسالی معتبر نیست — ${val.msg}`;
  }
  if (typeof body === "string" && body.trim()) {
    return `${body.trim()} (HTTP ${status ?? "?"})`;
  }
  // فاز ۱۱۳ — خطاهای شبکه بدون پاسخ: پیام عملیاتی به‌جای «خطای نامشخص»
  if (!anyE?.response) {
    if (anyE?.isAxiosError || anyE?.request) {
      const code = anyE.code ? ` (${anyE.code})` : "";
      return `ارتباط با سرور برقرار نشد${code} — اتصال شبکه/سرور را بررسی کنید و دوباره تلاش کنید`;
    }
    if (anyE?.message) return `خطا: ${anyE.message}`;
  }
  return statusFallback(status);
}
