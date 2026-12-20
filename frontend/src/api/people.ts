import { apiClient, paginationOf } from "./client";

export interface IdName {
  id: string;
  code: string;
  title: string;
}

export interface Counselor {
  id: string;
  counselor_code: string;
  first_name: string;
  last_name: string;
  national_id: string | null;
  professional_title: string | null;
  degree: string | null;
  specialty: string | null;
  license_number: string | null;
  license_expiry_date: string | null;
  license_verified?: boolean;
  work_mobile: string | null;
  email: string | null;
  capacity: number | null;
  service_location_title: string | null;
  // فاز ۶۴: فیلدهای فایل ورود مشاوران شرکت رز
  province_code?: string | null;
  province_name?: string | null;
  professional_rank?: string | null;
  contract_number?: string | null;
  sheba_number?: string | null;
  detailed_code?: string | null;
  status: string;
  has_account: boolean;
  // فاز ۲۸ - B05: وضعیت صلاحیت برای فهرست قابل رزرو
  bookable?: boolean;
  /** فاز ۱۳۱ — علت‌های غیرقابل‌رزرو بودن (B05) */
  bookable_reasons?: string[];
  approved_credentials?: number;
  pending_credentials?: number;
  // فاز ۱۰۶ - COUN-04: روز باقی‌مانده تا انقضای مجوز پایه (null = بدون تاریخ)
  license_days_left?: number | null;
}

export interface Applicant {
  id: string;
  external_id: string | null;
  employee_code: string | null;
  national_id: string | null;
  first_name: string;
  last_name: string;
  birth_date: string | null;
  gender: string | null;
  mobile: string | null;
  unit_title: string | null;
  organization_id: string | null;
  organization_name: string | null;
  service_location_title: string | null;
  referral_source: string | null;
  status: string;
  record_source: string;
  has_account: boolean;
}

export interface Paged<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export async function fetchOrgUnits(): Promise<IdName[]> {
  return (await apiClient.get("/org/units")).data.items;
}

export async function fetchServiceLocations(): Promise<IdName[]> {
  return (await apiClient.get("/org/locations")).data.items;
}

export async function fetchCounselors(params: { search?: string; page: number; page_size?: number }): Promise<Paged<Counselor>> {
  // فاز ۱۳۰ — تعداد سطرها اختیاری
  // فاز ۳۹ (v2): پاسخ صفحه‌بندی‌شده → data آرایه + total/page در meta.pagination
  const r = await apiClient.get("/counselors", { params: { ...params, page_size: params.page_size ?? 10 } });
  return { items: r.data, ...paginationOf(r) } as Paged<Counselor>;
}

export async function createCounselor(payload: Record<string, unknown>): Promise<Counselor> {
  return (await apiClient.post("/counselors", payload)).data;
}

export async function updateCounselor(id: string, payload: Record<string, unknown>): Promise<Counselor> {
  return (await apiClient.patch(`/counselors/${id}`, payload)).data;
}

// فاز ۱۲۶ — ساخت/اتخاذ خودکار حساب کاربری مشاور (کد ملی ← موبایل ← کد مشاور)
export async function ensureCounselorAccount(id: string): Promise<{ ok: boolean; username: string; has_account: boolean }> {
  return (await apiClient.post(`/counselors/${id}/ensure-account`)).data;
}

// فاز ۱۲۶ — پرکردن استان مشاورانِ بدون استان از شعبهٔ متصل
export async function backfillCounselorProvinces(): Promise<{ fixed: number; checked: number }> {
  return (await apiClient.post("/counselors/backfill-provinces")).data;
}

export async function fetchApplicants(params: { search?: string; page: number; page_size?: number }): Promise<Paged<Applicant>> {
  // فاز ۱۳۰ — تعداد سطرها اختیاری
  const r = await apiClient.get("/applicants", { params: { ...params, page_size: params.page_size ?? 10 } });
  return { items: r.data, ...paginationOf(r) } as Paged<Applicant>;
}

export async function createApplicant(payload: Record<string, unknown>): Promise<Applicant> {
  return (await apiClient.post("/applicants", payload)).data;
}

// ---------------- فاز ۸۷: حساب/توکن/درخواست/پروندهٔ الکترونیکی متقاضی ----------------

export async function createApplicantAccount(id: string, username: string): Promise<{ ok: boolean; username: string }> {
  return (await apiClient.post(`/applicants/${id}/account`, { username })).data;
}

export async function createApplicantActivationLink(id: string): Promise<{ username: string; activation_path: string; expires_at: string }> {
  return (await apiClient.post(`/applicants/${id}/activation-link`)).data;
}

export async function createApplicantRequest(
  id: string,
  payload: { topic: string; message?: string; preferred_date?: string; request_type?: string; city?: string },
): Promise<Record<string, unknown>> {
  return (await apiClient.post(`/applicants/${id}/requests`, payload)).data;
}

export async function enrollApplicantOrgPrograms(id: string): Promise<{ ok: boolean; programs: number; added: number }> {
  return (await apiClient.post(`/applicants/${id}/enroll-org-programs`)).data;
}

export interface ApplicantSummary {
  applicant: Applicant;
  organization_name: string | null;
  unit_title: string | null;
  user: { id: string; username: string; status: string; token_hours: number | null } | null;
  requests: { id: string; topic: string; status: string; request_type: string | null; created_at: string | null; case_id: string | null }[];
  intakes: { id: string; request_id: string; status: string; created_at: string | null }[];
  cases: { id: string; case_number: string; status: string; acceptance_date: string | null }[];
  timeline: { kind: string; id: string; title: string; at: string | null; status?: string; [k: string]: unknown }[];
}

export async function fetchApplicantSummary(id: string): Promise<ApplicantSummary> {
  return (await apiClient.get(`/applicants/${id}/summary`)).data;
}

// ---------------- فاز ۶۴: استان‌های پایه (کد رسمی ۰۱..۳۱) + ورود گروهی مشاوران ----------------

export interface Province {
  code: string;
  name: string;
  capital: string | null;
  area_code: string | null;
  is_active: boolean;
}

export async function fetchProvinces(): Promise<Province[]> {
  // فاز ۱۲۷ — /provinces احراز هویت می‌خواهد؛ اگر به‌هر دلیل (ری‌استارت API
  // وسط نشست، خطای توکن) شکست خورد، فالبکِ عمومی /public/provinces هر ۳۱
  // استان را می‌دهد تا کمبوی «استان» فرم‌ها هرگز خالی نماند.
  try {
    return (await apiClient.get("/provinces")).data.items;
  } catch {
    return (await apiClient.get("/public/provinces")).data.items;
  }
}

export interface CounselorImportResult {
  total: number;
  created: number;
  updated: number;
  failed: number;
  errors: { row: number; message: string }[];
}

/** دانلود قالب اکسل ورود مشاوران (همان ستون‌های فایل «اسامی مشاورین») */
export async function downloadCounselorsTemplate(): Promise<void> {
  const res = await apiClient.get("/counselors/import-template", { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rosepsy-counselors-import-template.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

export async function importCounselors(file: File): Promise<CounselorImportResult> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiClient.post("/counselors/import", form, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data;
}

// ---------------- فاز ۱۰۶ - COUN-04/05: هشدار انقضا، قرارداد نسخه‌دار، خروجی اکسل ----------------

export interface CounselorExpiryAlert {
  counselor_id: string;
  counselor_code: string;
  name: string;
  kind: "license" | "credential";
  title: string;
  license_number: string | null;
  branch_title: string | null;
  expires_at: string;
  days_left: number;
  severity: "expired" | "critical" | "warning";
}

export async function fetchCounselorExpiryAlerts(days = 60): Promise<CounselorExpiryAlert[]> {
  return (await apiClient.get("/counselors/expiry-alerts", { params: { days } })).data.items;
}

export async function exportCounselorsXlsx(filters: {
  specialty?: string;
  status?: string;
  expiring_within_days?: number;
}): Promise<void> {
  const res = await apiClient.get("/counselors/export.xlsx", {
    params: filters, responseType: "blob",
  });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rosedoctor-counselors.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

export interface CounselorContract {
  id: string;
  counselor_id: string;
  version_no: number;
  title: string;
  contract_number: string | null;
  start_date: string | null;
  end_date: string | null;
  share_center_pct: number | null;
  share_counselor_pct: number | null;
  file_path: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string | null;
}

export async function fetchCounselorContracts(counselorId: string): Promise<CounselorContract[]> {
  return (await apiClient.get(`/counselors/${counselorId}/contracts`)).data.items;
}

export async function addCounselorContract(
  counselorId: string,
  payload: {
    title: string;
    contract_number?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    share_center_pct?: number | null;
    share_counselor_pct?: number | null;
    notes?: string | null;
  },
): Promise<CounselorContract> {
  return (await apiClient.post(`/counselors/${counselorId}/contracts`, payload)).data;
}
