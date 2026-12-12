// فاز ۳۵ - B37 سند جامع: تست روان‌شناسی و تفسیر (D08: ناظر علمی)
import { apiClient, itemsOf } from "./client";

export interface PsychTest {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic_id: string | null;
  topic_name: string | null;
  // فاز ۵۰ - متادیتای کاتالوگ مرجع
  code?: string | null;
  age_range?: string | null;
  estimated_minutes?: number | null;
  accent_color?: string | null;
  sort_order?: number;
  status: "draft" | "pending_review" | "published" | "rejected";
  review_note: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  question_count?: number;
  interpretation_count?: number;
  attempt_count?: number;
  // فاز ۱۲۰ — فروش در سایت عمومی
  price_amount?: number;
  discount_percent?: number;
  payable_amount?: number;
  is_free?: boolean;
  created_at: string | null;
}

export interface PsychQuestion {
  id: string;
  test_id: string;
  prompt: string;
  options: { label: string; score: number }[];
  subscale?: string | null;
  // فاز ۸۳ - مسیر فایل تصویر پیوست (برای حفظ آن در جایگزینی کامل سؤال‌ها)
  image_path?: string | null;
  image_url?: string | null;
  sort_order: number;
}

export interface PsychInterpretation {
  id: string;
  test_id: string;
  score_min: number;
  score_max: number;
  label: string;
  guidance: string | null;
  sort_order: number;
}

export interface PsychAttempt {
  id: string;
  test_id: string;
  user_id: string;
  score: number;
  interpretation_label: string;
  interpretation_guidance: string | null;
  subscale_scores?: Record<string, number> | null;
  // فاز ۸۳ - بیشینهٔ نمرهٔ هر زیرمقیاس (بدون افشای نگاشت سؤال‌ها به مقیاس)
  subscale_maxes?: Record<string, number> | null;
  demographics?: Record<string, string> | null;
  // فاز ۶۳ - گزارش تحلیلی چندلایه (snapshot)
  result_payload?: ReportPayload | null;
  test_title?: string | null;
  // فاز ۷۰ - نتیجهٔ دیده‌شده + پروندهٔ متصل
  viewed_at?: string | null;
  case_id?: string | null;
  // فاز ۷۰ - فهرست سراسری کارکنان (psych-attempts)
  test_slug?: string | null;
  user_display_name?: string | null;
  user_username?: string | null;
  user_mobile?: string | null;
  case_number?: string | null;
  created_at: string | null;
}

// فاز ۶۳ - ساختار گزارش تحلیلی (مدل مرجع ای‌سنج)
export interface ReportScale {
  key: string;
  title: string;
  description?: string | null;
  color?: string | null;
  direction: "higher_worse" | "higher_better" | "balanced";
  score: number;
  max: number;
  percent: number;
  level: { label: string; text: string | null; guidance: string | null } | null;
  children: ReportScale[] | null;
}

export interface ReportPayload {
  version: number;
  total: { score: number; max: number; label: string | null; guidance: string | null };
  dominant: { key: string; title: string; percent: number } | null;
  scales: ReportScale[];
}

// فاز ۵۰ - مشخصات اولیه برگزارکننده (فرم مرجع)
export interface TestDemographics {
  gender?: string;
  age?: string;
  education?: string;
  marital?: string;
}

// فاز ۴۷ - مرکز آزمون: کاتالوگ عمومی + برگه پرسش‌نامه + اجرا
export interface PublicPsychTest {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  topic_name: string | null;
  code?: string | null;
  age_range?: string | null;
  estimated_minutes?: number | null;
  accent_color?: string | null;
  sort_order?: number;
  question_count: number;
}

export interface OrgTestBranding {
  org_id: string;
  brand_name: string | null;
  brand_logo_url: string | null;
  entry_title: string | null;
  entry_note: string | null;
}

export interface PublicPaper {
  test: {
    id: string; slug: string; title: string; description: string | null;
    code?: string | null; age_range?: string | null; estimated_minutes?: number | null; accent_color?: string | null;
    topic_name?: string | null;
  };
  /** فاز ۷۵ — عنوان نمایشی برنامهٔ سازمانی (در صورت درخواست با ?program=) */
  effective_title?: string | null;
  /** فاز ۷۵ — برندینگ سازمان (لوگو/عنوان/پیام صفحه ورودی) */
  branding?: OrgTestBranding | null;
  questions: {
    id: string; prompt: string; subscale?: string | null; options: string[];
    image_url?: string | null; sort_order: number;
  }[];
}

export interface AttemptResult {
  attempt: PsychAttempt;
  disclaimer: string;
}

export async function fetchPublicPsychTests(): Promise<PublicPsychTest[]> {
  const r = await apiClient.get<{ items: PublicPsychTest[] }>("/public/psych-tests");
  return r.data.items;
}

export async function fetchPublicPaper(slug: string, programId?: string): Promise<PublicPaper> {
  // فاز ۷۵ — با programId عنوان نمایشی برنامه و برندینگ سازمان هم برمی‌گردد
  const r = await apiClient.get<PublicPaper>(`/public/psych-tests/${slug}/paper`, {
    params: programId ? { program_id: programId } : undefined,
  });
  return r.data;
}

export async function submitPsychAttempt(
  slug: string,
  answers: number[],
  demographics?: TestDemographics | null,
): Promise<AttemptResult> {
  const r = await apiClient.post<AttemptResult>(`/public/psych-tests/${slug}/attempts`, {
    answers,
    demographics: demographics && Object.keys(demographics).length ? demographics : null,
  });
  return r.data;
}

export async function fetchPsychTests(): Promise<PsychTest[]> {
  const r = await apiClient.get<{ items: PsychTest[] }>("/psych-tests");
  return r.data.items;
}

export async function createPsychTest(payload: Record<string, unknown>): Promise<PsychTest> {
  const r = await apiClient.post<PsychTest>("/psych-tests", payload);
  return r.data;
}

export async function updatePsychTest(id: string, payload: Record<string, unknown>): Promise<PsychTest> {
  const r = await apiClient.patch<PsychTest>(`/psych-tests/${id}`, payload);
  return r.data;
}

export async function submitPsychTestForReview(id: string): Promise<PsychTest> {
  const r = await apiClient.post<PsychTest>(`/psych-tests/${id}/submit-review`, {});
  return r.data;
}

export async function reviewPsychTest(
  id: string,
  payload: { approve: boolean; note?: string },
): Promise<PsychTest> {
  const r = await apiClient.post<PsychTest>(`/psych-tests/${id}/review`, payload);
  return r.data;
}

export async function fetchPsychQuestions(testId: string): Promise<PsychQuestion[]> {
  const r = await apiClient.get<{ items: PsychQuestion[] }>(`/psych-tests/${testId}/questions`);
  return r.data.items;
}

export async function addPsychQuestion(
  testId: string,
  payload: { prompt: string; options: { label: string; score: number }[]; subscale?: string | null },
): Promise<PsychQuestion> {
  const r = await apiClient.post<PsychQuestion>(`/psych-tests/${testId}/questions`, payload);
  return r.data;
}

export async function fetchInterpretations(testId: string): Promise<PsychInterpretation[]> {
  const r = await apiClient.get<{ items: PsychInterpretation[] }>(`/psych-tests/${testId}/interpretations`);
  return r.data.items;
}

export async function addInterpretation(
  testId: string,
  payload: { score_min: number; score_max: number; label: string; guidance?: string },
): Promise<PsychInterpretation> {
  const r = await apiClient.post<PsychInterpretation>(`/psych-tests/${testId}/interpretations`, payload);
  return r.data;
}

export async function fetchPsychAttempts(testId: string): Promise<PsychAttempt[]> {
  const r = await apiClient.get(`/psych-tests/${testId}/attempts`);
  return itemsOf<PsychAttempt>(r);
}

// ====================================================== فاز ۸۳ - فرم‌ساز گرافیکی
/** سطح تفسیر مقیاس (بازهٔ نمره) — شکل seed scales.json */
export interface ScaleLevel {
  min: number;
  max: number;
  label: string;
  text?: string;
  guidance?: string | null;
}

/** گرهٔ مقیاس خروجی سرور (با id و فرزندان بازگشتی) */
export interface PsychScaleNode {
  id: string;
  key: string;
  title: string;
  description: string | null;
  match_names: string[] | null;
  levels: ScaleLevel[] | null;
  direction: "higher_worse" | "higher_better" | "balanced";
  color: string | null;
  sort_order: number;
  children: PsychScaleNode[];
}

/** جایگزینی کامل سؤال‌ها به ترتیب ارسالی — id موجود یعنی ویرایش، بدون id یعنی جدید */
export async function putPsychQuestions(
  testId: string,
  items: Array<{
    id?: string | null;
    prompt: string;
    options: { label: string; score: number }[];
    subscale?: string | null;
    image_path?: string | null;
  }>,
): Promise<PsychQuestion[]> {
  const r = await apiClient.put<{ items: PsychQuestion[] }>(`/psych-tests/${testId}/questions`, { items });
  return r.data.items;
}

/** جایگزینی کامل بازه‌های تفسیر به ترتیب ارسالی */
export async function putPsychInterpretations(
  testId: string,
  items: Array<{ id?: string | null; score_min: number; score_max: number; label: string; guidance?: string | null }>,
): Promise<PsychInterpretation[]> {
  const r = await apiClient.put<{ items: PsychInterpretation[] }>(`/psych-tests/${testId}/interpretations`, { items });
  return r.data.items;
}

/** درخت مقیاس‌های ابزار (گزارش تحلیلی سطح‌بندی‌شده) */
export async function fetchPsychScales(testId: string): Promise<PsychScaleNode[]> {
  const r = await apiClient.get<{ items: PsychScaleNode[] }>(`/psych-tests/${testId}/scales`);
  return r.data.items;
}

/** گرهٔ مقیاس برای جایگزینی کامل — درخت با فرزندان بازگشتی */
export interface ScaleReplaceNode {
  key: string;
  title: string;
  description?: string | null;
  match_names?: string[] | null;
  levels?: ScaleLevel[] | null;
  direction: "higher_worse" | "higher_better" | "balanced";
  color?: string | null;
  children: ScaleReplaceNode[];
}

/** جایگزینی کامل درخت مقیاس‌ها — والد قبل از فرزند ارسال می‌شود */
export async function putPsychScales(
  testId: string,
  items: ScaleReplaceNode[],
): Promise<PsychScaleNode[]> {
  const r = await apiClient.put<{ items: PsychScaleNode[] }>(`/psych-tests/${testId}/scales`, { items });
  return r.data.items;
}

/** آپلود عکس پیوست سؤال (PNG/JPG/WEBP، حداکثر ۵MB) → {image_path, image_url} */
export async function uploadPsychQuestionImage(testId: string, file: File): Promise<{ image_path: string; image_url: string }> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await apiClient.post<{ image_path: string; image_url: string }>(
    `/psych-tests/${testId}/question-image`,
    fd,
  );
  return r.data;
}

export async function fetchMyPsychResults(): Promise<PsychAttempt[]> {
  const r = await apiClient.get("/my/psych-results");
  return itemsOf<PsychAttempt>(r);
}

// ====================================================== فاز ۷۰
/** ثبت «دیده‌شدن» نتیجهٔ آزمون توسط خود کاربر (زمان اولین بازدید می‌ماند). */
export async function markAttemptViewed(attemptId: string): Promise<void> {
  await apiClient.post(`/my/psych-results/${attemptId}/viewed`, {});
}

/** فهرست سراسری «آزمون‌های برگزارشده» برای کارکنان (فیلتر اختیاری). */
export async function fetchPsychAttemptsAll(params?: { test_id?: string; q?: string }): Promise<PsychAttempt[]> {
  // فاز ۷۰ ب: پاکت v2 پاسخ {items,total} را به آرایهٔ برهنه می‌شکند — itemsOf هر دو شکل را می‌خواند
  const r = await apiClient.get("/psych-attempts", { params });
  return itemsOf<PsychAttempt>(r);
}

/** ایجاد پرونده برای آزمون‌دهنده از روی اجرای آزمون. */
export async function createCaseFromAttempt(attemptId: string): Promise<{
  case_id: string; case_number: string; case_created: boolean;
  applicant_id: string; applicant_created: boolean; linked_attempts: number;
}> {
  const r = await apiClient.post(`/psych-attempts/${attemptId}/create-case`, {});
  return r.data;
}

/** نتایج آزمون‌های متصل به یک پرونده (تب «نتایج آزمون»). */
export async function fetchCasePsychAttempts(caseId: string): Promise<PsychAttempt[]> {
  const r = await apiClient.get(`/cases/${caseId}/psych-attempts`);
  return itemsOf<PsychAttempt>(r);
}
