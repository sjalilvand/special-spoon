import { apiClient, paginationOf } from "./client";

export interface ConsultationRow {
  id: string;
  full_name: string;
  mobile: string;
  topic: string;
  preferred_date: string | null;
  preferred_slot: string | null;
  message: string | null;
  status: string;
  created_at: string | null;
  handled_by_name: string | null;
  reception_note: string | null;
  contact_attempts: number;
  city: string | null;
  referral_source: string | null;
  preferred_counselor_id: string | null;
  /** فاز ۱۱۴ — نام مشاور انتخابی مراجع + نوع مشاوره (حضوری/تلفنی/چت آنلاین) */
  preferred_counselor_name: string | null;
  session_type: string | null;
  preferred_start_at: string | null;
  /** فاز ۶۹: وضعیت پرداخت آنلاین رزرو (زرین‌پال) */
  payment_status: string;
  paid_at: string | null;
  /** فاز ۹۰ — پروندهٔ حاصل از تبدیل؛ برای نمایش شماره پرونده در جدول */
  case_id: string | null;
  case_number: string | null;
  /** فاز ۱۱۳ — نوع پذیرش و سازمان مبدأ */
  request_type?: string | null;
  intake_type?: string | null;
  organization_id?: string | null;
  organization_name?: string | null;
}

export const CONSULT_PAYMENT_META: Record<string, { label: string; color: "success" | "warning" | "error" | "default" }> = {
  not_required: { label: "بدون پرداخت آنلاین", color: "default" },
  pending: { label: "در انتظار پرداخت", color: "warning" },
  paid: { label: "پرداخت شده ✓", color: "success" },
  failed: { label: "پرداخت ناموفق", color: "error" },
};

export const ORG_INTAKE_META: Record<string, { label: string; color: "success" | "warning" | "info" | "default" }> = {
  open: { label: "آزاد (اینترنتی)", color: "info" },
  organizational: { label: "سازمانی", color: "success" },
  referred: { label: "معرفی‌شده", color: "warning" },
};

export const ORG_REQUEST_TYPE_META: Record<string, { label: string; color: "success" | "warning" | "info" | "default" }> = {
  online: { label: "اینترنتی", color: "info" },
  in_person: { label: "حضوری", color: "success" },
  phone: { label: "تلفنی", color: "warning" },
};

// فاز ۱۱۹ — P1-02 سند توسعه v2: واژگان کامل چرخهٔ پذیرش (فیلتر و دیالوگ از همین مپ تغذیه می‌شوند)
export const CONSULT_STATUS_META: Record<string, { label: string; color: "success" | "warning" | "info" | "default" }> = {
  new: { label: "جدید", color: "warning" },
  in_review: { label: "در حال بررسی", color: "info" },
  needs_info: { label: "نیازمند اطلاعات تکمیلی", color: "warning" },
  accepted: { label: "پذیرفته‌شده", color: "success" },
  assignment_pending: { label: "در انتظار تخصیص", color: "info" },
  converted: { label: "تبدیل به متقاضی", color: "success" },
  referred: { label: "ارجاع‌شده", color: "info" },
  declined: { label: "عدم پذیرش", color: "default" },
  cancelled: { label: "لغوشده", color: "default" },
  archived: { label: "بایگانی", color: "default" },
};

export async function fetchConsultationRequests(params: {
  status?: string;
  /** فاز ۹۰ — جست‌وجو (نام/موبایل/موضوع/شهر/شمارهٔ پرونده) */
  search?: string;
  page: number;
  /** فاز ۱۳۰ — تعداد سطرها: ۱۰/۲۰/۵۰/۱۰۰/۲۰۰ */
  page_size?: number;
}): Promise<{ items: ConsultationRow[]; total: number }> {
  // فاز ۳۹ (v2): data آرایه + total در meta.pagination
  const r = await apiClient.get("/consultation-requests", { params: { ...params, page_size: params.page_size ?? 20 } });
  return { items: r.data, total: Number(paginationOf(r).total ?? 0) };
}

export async function updateConsultationRequest(
  id: string,
  payload: { status: string; reception_note?: string; add_contact_attempt?: boolean }
): Promise<void> {
  await apiClient.patch(`/consultation-requests/${id}`, payload);
}

export async function createManualConsultationRequest(payload: {
  full_name: string;
  mobile: string;
  topic: string;
  preferred_date?: string;
  request_type?: string;
  preferred_slot?: string;
  city?: string;
  referral_source?: string;
  message?: string;
  reception_note?: string;
}): Promise<{ id: string }> {
  return (await apiClient.post("/consultation-requests", payload)).data;
}

export async function uploadCounselorPhoto(id: string, file: File): Promise<void> {
  const fd = new FormData();
  fd.append("file", file);
  await apiClient.post(`/counselors/${id}/photo`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
}

export async function fetchIntake(crId: string): Promise<{
  exists: boolean;
  status: string | null;
  data: Record<string, string | undefined>;
  filled_by_name: string | null;
  updated_at: string | null;
}> {
  return (await apiClient.get(`/consultation-requests/${crId}/intake`)).data;
}

export async function saveIntake(crId: string, data: Record<string, unknown>): Promise<unknown> {
  return (await apiClient.post(`/consultation-requests/${crId}/intake`, { data })).data;
}

export async function finalizeIntake(crId: string): Promise<unknown> {
  return (await apiClient.post(`/consultation-requests/${crId}/intake/finalize`, {})).data;
}
// ---------------------------------------------------------------- فاز ۱۱۴ — کارتابل مشاور
export interface MyConsultRow {
  id: string;
  full_name: string;
  mobile: string;
  topic: string;
  preferred_start_at: string | null;
  preferred_counselor_id: string | null;
  preferred_counselor_name: string | null;
  session_type: string | null;
  status: string;
  created_at: string | null;
  organization_name?: string | null;
}

/** درخواست‌های منتسب به مشاور جاری (کارتابل مشاور — بند بازخورد میدانی) */
export async function fetchMyConsultRequests(): Promise<{ items: MyConsultRow[]; counselor_id: string | null }> {
  return (await apiClient.get("/consultation-requests/mine")).data;
}

/** گرفتن آزمون توسط مشاور برای مراجع پرونده (فاز ۱۱۴) */
export async function assignPsychTest(caseId: string, testId: string): Promise<{ test_id: string; test_title: string; run_path: string; notified: boolean }> {
  return (await apiClient.post(`/cases/${caseId}/assign-psych-test`, { test_id: testId })).data;
}

/** ارسال نظرسنجی رضایت پس از مشاوره (فاز ۱۱۴) */
export async function sendSatisfactionSurvey(caseId: string): Promise<{ template_id: string; template_title: string; notified: boolean }> {
  return (await apiClient.post(`/cases/${caseId}/satisfaction-survey`, {})).data;
}

/** فاز ۱۱۴ — برچسب فارسی نوع مشاوره */
export const SESSION_TYPE_LABEL: Record<string, string> = {
  in_person: "حضوری",
  phone: "تلفنی",
  online: "چت آنلاین (صوتی/تصویری)",
};

/** فاز ۱۱۵ — تخصیص‌های آزمون/پرسشنامهٔ پرونده (دید مشاور) */
export interface CaseTaskRow {
  id: string;
  kind: "psych_test" | "form";
  title: string;
  status: "pending" | "completed";
  path: string | null;
  created_at: string | null;
  note: string | null;
}

export async function fetchCaseTaskAssignments(caseId: string): Promise<{ items: CaseTaskRow[] }> {
  return (await apiClient.get(`/cases/${caseId}/task-assignments`)).data;
}

/** ارسال پرسشنامه (فرم) به مراجع پرونده */
export async function sendFormToApplicant(caseId: string, templateId: string): Promise<{ template_id: string; template_title: string; notified: boolean }> {
  return (await apiClient.post(`/cases/${caseId}/send-form`, { template_id: templateId })).data;
}
