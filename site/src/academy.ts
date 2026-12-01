// فاز ۸۶ - آکادمی رز دکتر: کلاینت ویترین دوره + ورود OTP + سبد خرید + پرداخت
// (الگوی همان api.ts سایت؛ توکن در localStorage با انقضای ۳۰ روزه سمت سرور)

const TOKEN_KEY = "rosepsy_academy_token";
const USER_KEY = "rosepsy_academy_user";
const CART_KEY = "rosepsy_academy_cart";
export const CART_EVENT = "rosepsy-cart-changed";

// ---------------------------------------------------------------- انواع
export interface AcademyUser {
  id: string;
  display_name: string;
  mobile: string;
}

export interface AcademySession {
  access_token: string;
  user: AcademyUser;
}

export interface AcademyMaterialSummary {
  id: string;
  title: string;
  material_type: string;
  is_downloadable: boolean;
  is_preview: boolean;
  availability: string;
}

export interface AcademyEpisode {
  id: string;
  title: string;
  description: string | null;
  duration_minutes: number;
  sort_order: number;
  is_free: boolean;
  release_after_days: number;
  has_video: boolean;
  has_materials: boolean;
  materials?: AcademyMaterialSummary[];
  has_page: boolean;
  sequential: boolean;
  is_required: boolean;
  session_date: string | null;
}

export interface AcademyCourseSummary {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  topic_name: string | null;
  topic_slug: string | null;
  price_amount: number;
  currency: string;
  is_free: boolean;
  cover_image_url: string | null;
  episodes_count: number;
  free_episodes_count: number;
  total_minutes: number;
}

export interface AcademyCourseDetail extends AcademyCourseSummary {
  description: string | null;
  trailer_url: string | null;
  starts_at: string | null;
  episodes: AcademyEpisode[];
}

export interface AcademyMyCourse {
  enrollment_id: string;
  status: "pending" | "active" | "completed" | "cancelled";
  activated_at: string | null;
  course: {
    id: string;
    slug: string;
    title: string;
    summary: string | null;
    cover_image_url: string | null;
    price_amount: number;
    is_free: boolean;
    episodes_count: number;
  };
  watched_count: number;
  order: { id: string; order_number: string; status: string; payable_amount: number } | null;
}

export interface MyCourseDetail extends AcademyCourseSummary {
  description: string | null;
  trailer_url: string | null;
  enrollment_status: string;
  activated_at: string | null;
  episodes: (AcademyEpisode & { watched?: boolean; access?: string; percent?: number; seconds?: number })[];
}

// ---------------------------------------------------------------- نشست (OTP)
export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AcademyUser | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function saveSession(s: AcademySession): void {
  localStorage.setItem(TOKEN_KEY, s.access_token);
  localStorage.setItem(USER_KEY, JSON.stringify(s.user));
}

export function clearSession(): void {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

function authHeaders(): Record<string, string> {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function detail(r: Response, fallback: string): Promise<never> {
  const d = await r.json().catch(() => null);
  throw new Error((d && d.detail) || fallback);
}

// ---------------------------------------------------------------- OTP
export async function academyRequestCode(
  mobile: string,
): Promise<{ status: string; expires_in: number; dev_code?: string; dev_notice?: string }> {
  const r = await fetch("/api/v1/academy/auth/request-code", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile }),
  });
  if (!r.ok) await detail(r, "خطا در ارسال کد تأیید");
  return r.json();
}

export async function academyVerifyCode(
  mobile: string,
  code: string,
  fullName?: string,
): Promise<AcademySession> {
  const r = await fetch("/api/v1/academy/auth/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ mobile, code, full_name: fullName || undefined }),
  });
  if (!r.ok) await detail(r, "کد وارد شده نادرست است");
  return r.json();
}

// ---------------------------------------------------------------- ویترین عمومی
export async function fetchAcademyCourses(options: {
  topic?: string; search?: string; limit?: number; offset?: number; ids?: string[]; signal?: AbortSignal;
} = {}): Promise<{ items: AcademyCourseSummary[]; has_more: boolean }> {
  const query = new URLSearchParams();
  if (options.topic) query.set("topic", options.topic);
  if (options.search) query.set("search", options.search);
  if (options.limit) query.set("limit", String(options.limit));
  if (options.offset) query.set("offset", String(options.offset));
  options.ids?.forEach((id) => query.append("course_ids", id));
  const response = await fetch(`/api/v1/academy/courses?${query}`, { signal: options.signal });
  if (!response.ok) throw new Error("خطا در دریافت دوره‌ها");
  return response.json();
}

export async function fetchAcademyTopics(): Promise<{ items: { slug: string; name: string }[] }> {
  return (await academyRequest("/topics")).json();
}

export async function fetchAcademyCourse(slug: string): Promise<AcademyCourseDetail> {
  const r = await fetch(`/api/v1/academy/courses/${encodeURIComponent(slug)}`);
  if (r.status === 404) throw new Error("دوره یافت نشد یا منتشر نشده است");
  if (!r.ok) throw new Error("خطا در دریافت دوره");
  return r.json();
}

// ---------------------------------------------------------------- سبد خرید
export function getCart(): string[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    const arr = raw ? (JSON.parse(raw) as string[]) : [];
    return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function addToCart(courseId: string): void {
  const cur = getCart();
  if (!cur.includes(courseId)) {
    localStorage.setItem(CART_KEY, JSON.stringify([...cur, courseId]));
    window.dispatchEvent(new CustomEvent(CART_EVENT));
  }
}

export function removeFromCart(courseId: string): void {
  localStorage.setItem(CART_KEY, JSON.stringify(getCart().filter((id) => id !== courseId)));
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function clearCart(): void {
  localStorage.removeItem(CART_KEY);
  window.dispatchEvent(new CustomEvent(CART_EVENT));
}

export function cartCount(): number {
  return getCart().length;
}

// ---------------------------------------------------------------- پرداخت
export interface CheckoutResult {
  order: {
    id: string;
    order_number: string;
    payable_amount: number;
    courses: { id: string; title: string; price: number }[];
  } | null;
  enrolled_free: { course_id: string; title: string; status: string }[];
}

export async function academyCheckout(courseIds: string[]): Promise<CheckoutResult> {
  const r = await fetch("/api/v1/academy/checkout", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ course_ids: courseIds }),
  });
  if (!r.ok) await detail(r, "خطا در ثبت سفارش");
  return r.json();
}

export interface PayResult {
  redirect_url: string;
  authority: string;
  gateway: string;
  order_number: string;
  amount: number;
  currency: string;
}

export async function academyPay(orderId: string): Promise<PayResult> {
  const r = await fetch(`/api/v1/academy/orders/${orderId}/pay`, {
    method: "POST",
    headers: { ...authHeaders() },
  });
  if (!r.ok) await detail(r, "خطا در آغاز پرداخت");
  return r.json();
}

export interface AcademyOrderStatus {
  id: string;
  order_number: string;
  status: "pending" | "paid" | "cancelled" | "failed";
  payable_amount: number;
  currency: string;
  items: { course_id: string; title: string; price_amount: number }[];
  payment: { gateway: string; status: string; fail_reason: string | null; paid_at: string | null } | null;
}

export async function academyOrderStatus(orderId: string): Promise<AcademyOrderStatus> {
  const r = await fetch(`/api/v1/academy/orders/${orderId}`, { headers: { ...authHeaders() } });
  if (!r.ok) await detail(r, "خطا در بررسی وضعیت سفارش");
  return r.json();
}

// ---------------------------------------------------------------- دوره‌های من
export async function fetchAcademyMe(): Promise<{ user: AcademyUser; courses: AcademyMyCourse[] }> {
  const r = await fetch("/api/v1/academy/me", { headers: { ...authHeaders() } });
  if (r.status === 401) throw new Error("unauthorized");
  if (!r.ok) throw new Error("خطا در دریافت دوره‌های من");
  return r.json();
}

export async function fetchAcademyMyCourse(courseId: string): Promise<MyCourseDetail> {
  const r = await fetch(`/api/v1/academy/me/courses/${courseId}`, { headers: { ...authHeaders() } });
  if (!r.ok) await detail(r, "دسترسی به این دوره مجاز نیست");
  return r.json();
}

// ---------------------------------------------------------------- پخش ویدیو
export async function fetchVideoAccess(
  sessionId: string,
): Promise<{ kind: "mp4" | "embed"; url: string; title: string }> {
  const r = await fetch(`/api/v1/academy/videos/${sessionId}`, { headers: { ...authHeaders() } });
  if (!r.ok) await detail(r, "دسترسی به این ویدیو مجاز نیست");
  return r.json();
}

export async function markWatched(sessionId: string, watched = true): Promise<void> {
  await academyRequest(`/videos/${sessionId}/watched`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ watched }),
  });
}

export type AcademyMaterial = {
  id: string; filename: string; title: string; description: string | null; media_type: string;
  can_download: boolean; can_view: boolean; source_type: string; is_preview: boolean; material_type: string;
};
export type AcademyExam = { id: string; title: string; duration_minutes: number | null };
export type AcademyAttempt = {
  attempt: { id: string; started_at: string };
  exam: AcademyExam;
  questions: { id: string; prompt: string; options: string[] }[];
  answers: (number | null)[];
  practice: { id: string; prompt: string }[];
};
export type AcademyCertificate = {
  id: string; title: string; certificate_number: string; revoked: boolean;
};

async function academyRequest(path: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(`/api/v1/academy${path}`, {
    ...options, headers: { ...authHeaders(), ...options?.headers },
  });
  if (!response.ok) return detail(response, "ارتباط با آکادمی برقرار نشد");
  return response;
}

export async function fetchMaterials(sessionId: string): Promise<{ items: AcademyMaterial[] }> {
  return (await academyRequest(`/sessions/${sessionId}/materials`)).json();
}

export async function fetchMaterialLink(materialId: string, download: boolean): Promise<{ url: string }> {
  const path = download ? "download-ticket" : "link";
  return (await academyRequest(`/materials/${materialId}/${path}`, { method: "POST" })).json();
}

export async function fetchCourseExams(courseId: string): Promise<{ items: AcademyExam[] }> {
  return (await academyRequest(`/courses/${courseId}/exams`)).json();
}

export async function startCourseExam(examId: string): Promise<AcademyAttempt | { result: Awaited<ReturnType<typeof submitCourseExam>> }> {
  return (await academyRequest(`/exams/${examId}/attempts`, { method: "POST" })).json();
}

export async function submitCourseExam(attemptId: string, answers: (number | null)[], finalizeSaved = false): Promise<{
  passed: boolean; score_percent: number; certificate?: AcademyCertificate;
}> {
  return (await academyRequest(`/exams/attempts/${attemptId}/submit`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers, finalize_saved: finalizeSaved }),
  })).json();
}

export async function fetchAcademyCertificates(): Promise<{ items: AcademyCertificate[] }> {
  return (await academyRequest("/certificates")).json();
}

export async function downloadCertificate(certificate: AcademyCertificate): Promise<void> {
  const response = await academyRequest(`/certificates/${certificate.id}/pdf`);
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `${certificate.certificate_number}.pdf`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export type AcademyArticle = { id: string; slug: string; title: string; summary: string | null; topic_name: string | null };

export async function fetchAcademyArticles(): Promise<{ items: AcademyArticle[] }> {
  return (await academyRequest("/articles")).json();
}

export async function fetchAcademyArticle(slug: string): Promise<AcademyArticle & { body: string }> {
  return (await academyRequest(`/articles/${encodeURIComponent(slug)}`)).json();
}


export async function saveCourseExamAnswers(attemptId: string, answers: (number | null)[]): Promise<void> {
  await academyRequest(`/exams/attempts/${attemptId}/answers`, {
    method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ answers }),
  });
}


export async function fetchLessonPage(sessionId: string): Promise<{ title: string; body_html: string; can_track: boolean }> {
  return (await academyRequest(`/sessions/${sessionId}/page`)).json();
}

export async function saveLessonProgress(sessionId: string, percent: number, seconds: number): Promise<void> {
  await academyRequest(`/videos/${sessionId}/watched`, {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ percent, seconds }),
  });
}
