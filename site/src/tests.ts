// فاز ۱۲۰ - فروشگاه آزمون‌های روان‌شناسی سایت عمومی
// (الگوی academy.ts؛ همان هویت OTP — توکن rosepsy_academy_token)
import { getToken } from "./academy";

export interface PublicTest {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic_name: string | null;
  code: string | null;
  age_range: string | null;
  estimated_minutes: number | null;
  accent_color: string | null;
  sort_order: number;
  question_count: number;
  price_amount: number;
  discount_percent: number;
  payable_amount: number;
  is_free: boolean;
}

export interface TestAccess {
  price_amount: number;
  discount_percent: number;
  payable_amount: number;
  is_free: boolean;
  purchased: boolean;
  attempt_count?: number;
}

export interface PaperQuestion {
  id: string;
  prompt: string;
  options: string[]; // برچسب‌ها بدون امتیاز (امتیاز هرگز به کلاینت نمی‌رود)
  image_url: string | null;
}

export interface Paper {
  test: { id: string; slug: string; title: string; effective_title?: string | null; branding?: Record<string, unknown> | null };
  questions: PaperQuestion[];
  instruction?: string | null;
}

export interface AttemptResult {
  id: string;
  test_id: string;
  test_slug?: string | null;
  test_title?: string | null;
  score: number;
  interpretation_label: string;
  interpretation_guidance: string | null;
  subscale_scores: Record<string, number> | null;
  subscale_maxes: Record<string, number> | null;
  demographics: Record<string, unknown> | null;
  result_payload: {
    version: number;
    total: { score: number; max: number; label: string | null; guidance: string | null };
    dominant: { key: string; title: string; percent: number } | null;
    scales: Array<{
      key: string; title: string; description: string | null;
      score: number; max: number; percent: number;
      level: { label: string; text: string; guidance: string | null } | null;
      children: null;
    }>;
  } | null;
  created_at: string | null;
}

function authHeaders(): Record<string, string> {
  const tk = getToken();
  return tk ? { Authorization: `Bearer ${tk}` } : {};
}

async function detail(r: Response, fallback: string): Promise<string> {
  try {
    const j = await r.json();
    return j?.detail ? String(j.detail) : fallback;
  } catch {
    return fallback;
  }
}

const fa = (n: number) => n.toLocaleString("fa-IR");
export { fa };

export async function fetchPublicTests(): Promise<PublicTest[]> {
  const r = await fetch("/api/v1/public/psych-tests", { cache: "no-store" });
  if (!r.ok) throw new Error("دریافت فهرست آزمون‌ها ناموفق بود");
  const j = await r.json();
  return j.items as PublicTest[];
}

export async function fetchTestAccess(slug: string): Promise<TestAccess> {
  const r = await fetch(`/api/v1/public/psych-tests/${slug}/access`, {
    cache: "no-store", headers: { ...authHeaders() },
  });
  if (!r.ok) throw new Error(await detail(r, "دریافت وضعیت آزمون ناموفق بود"));
  return r.json();
}

export async function purchaseTest(slug: string): Promise<{ order: { id: string; payable_amount: number }; redirect_url: string }> {
  const r = await fetch(`/api/v1/public/psych-tests/${slug}/purchase`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() }, body: "{}",
  });
  if (!r.ok) throw new Error(await detail(r, "آغاز پرداخت ناموفق بود"));
  return r.json();
}

export async function fetchPurchaseStatus(orderId: string): Promise<{
  order_id: string; status: string; payable_amount: number; test_slug: string | null; test_title: string | null;
  tests: { id: string; slug: string; title: string }[];
}> {
  const r = await fetch(`/api/v1/public/psych-purchase/${orderId}`, {
    cache: "no-store", headers: { ...authHeaders() },
  });
  if (!r.ok) throw new Error(await detail(r, "دریافت وضعیت سفارش ناموفق بود"));
  return r.json();
}

export async function fetchTestPaper(slug: string): Promise<Paper> {
  const r = await fetch(`/api/v1/public/psych-tests/${slug}/paper`, {
    cache: "no-store", headers: { ...authHeaders() },
  });
  if (!r.ok) throw new Error(await detail(r, "دریافت پرسش‌نامه ناموفق بود"));
  return r.json();
}

export async function submitAttempt(slug: string, answers: number[]): Promise<{ attempt: AttemptResult }> {
  const r = await fetch(`/api/v1/public/psych-tests/${slug}/attempts`, {
    method: "POST", headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ answers }),
  });
  if (!r.ok) throw new Error(await detail(r, "ثبت پاسخ‌ها ناموفق بود"));
  return r.json();
}

export async function fetchMyResults(): Promise<AttemptResult[]> {
  const r = await fetch("/api/v1/my/psych-results", {
    cache: "no-store", headers: { ...authHeaders() },
  });
  if (!r.ok) throw new Error(await detail(r, "دریافت نتایج ناموفق بود"));
  const j = await r.json();
  return (j.items ?? []) as AttemptResult[];
}
