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

export interface CounselorListFilters {
  search?: string;
  name?: string;
  national_id?: string;
  mobile?: string;
  province_code?: string;
  rank?: string;
  status?: string;
}

export async function fetchCounselors(params: CounselorListFilters & { page: number; page_size?: number }): Promise<Paged<Counselor>> {
  // فاز ۱۳۰ — تعداد سطرها اختیاری
  // فاز ۳۹ (v2): پاسخ صفحه‌بندی‌شده → data آرایه + total/page در meta.pagination
  // فاز ۱۳۲ — فیلترهای ستونی: خروجی اکسل با همین پارامترها همگام است
  const { name, national_id, mobile, province_code, rank, status, ...rest } = params;
  const extra = {
    name: name || undefined,
    national_id: national_id || undefined,
    mobile: mobile || undefined,
    province_code: province_code || undefined,
    rank: rank || undefined,
    status: status || undefined,
  };
  const r = await apiClient.get("/counselors", { params: { ...rest, ...extra, page_size: params.page_size ?? 10 } });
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

/** نگاشت شکل عمومی (بدون پوشش envelope) به فهرست استان */
function provincesOf(raw: unknown): Province[] {
  const items = Array.isArray(raw)
    ? (raw as Province[])
    : Array.isArray((raw as { items?: unknown })?.items)
      ? ((raw as { items: Province[] }).items)
      : [];
  // شکل عمومی capital دارد و فیلدهای اختیاری جدول پایه را ندارد — نرمال می‌کنیم
  return items.map((p) => ({
    code: String(p.code),
    name: String(p.name),
    capital: p.capital ?? null,
    area_code: p.area_code ?? null,
    is_active: p.is_active ?? true,
  }));
}

export async function fetchProvinces(): Promise<Province[]> {
  // فاز ۱۲۷/۱۳۲ — سه لایه: /provinces احرازدار → /api/v2/public → fetch خام
  // /api/v1/public/provinces (بدون توکن و بدون envelope). هر سه مسیر شکست
  // بخورند، خطا به فرم برمی‌گردد تا Alert «تلاش دوباره» نشان داده شود.
  try {
    return provincesOf((await apiClient.get("/provinces")).data);
  } catch { /* مسیر بعدی */ }
  try {
    return provincesOf((await apiClient.get("/public/provinces")).data);
  } catch { /* مسیر بعدی */ }
  const base = (apiClient.defaults.baseURL ?? "/api/v2").replace("/api/v2", "/api/v1");
  const res = await fetch(`${base}/public/provinces`);
  if (!res.ok) throw new Error("فهرست استان‌ها بارگذاری نشد");
  return provincesOf(await res.json());
}

export interface CounselorCompareRowFile {
  row: number;
  name: string;
  national_id: string | null;
  mobile: string | null;
}

export interface CounselorCompareRowSystem extends CounselorCompareRowFile {
  counselor_code: string;
  province: string | null;
  status: string;
  bookable: boolean;
}

export interface CounselorCompareResult {
  file_total: number;
  file_unique: number;
  invalid_rows: (CounselorCompareRowFile & { reason: string })[];
  system_total: number;
  in_both: number;
  only_in_system: CounselorCompareRowSystem[];
  only_in_file: CounselorCompareRowFile[];
}

/** فاز ۱۳۲ — مقایسهٔ فایل اکسل کارفرما با فهرست مشاوران (بدون درج) */
export async function compareCounselorsXlsx(file: File): Promise<CounselorCompareResult> {
  const form = new FormData();
  form.append("file", file);
  return (await apiClient.post("/counselors/compare-xlsx", form)).data;
}

/** فاز ۱۳۲ — خروجی اکسلِ همان مقایسه (چهار شیت) */
export async function exportCounselorsCompareXlsx(file: File): Promise<void> {
  const form = new FormData();
  form.append("file", file);
  const res = await apiClient.post("/counselors/compare-export.xlsx", form, { responseType: "blob" });
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "rosedoctor-counselors-compare.xlsx";
  a.click();
  URL.revokeObjectURL(url);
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

export async function exportCounselorsXlsx(filters: CounselorListFilters & {
  specialty?: string;
  expiring_within_days?: number;
}): Promise<void> {
  // فاز ۱۳۲ — فیلترها دقیقاً همان‌هایی که جدول نشان می‌دهد (نام/کدملی/موبایل/
  // استان/رتبه/وضعیت + جست‌وجو) تا خروجی با تصویر صفحه یکی باشد
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(filters)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") cleaned[k] = v;
  }
  const res = await apiClient.get("/counselors/export.xlsx", {
    params: cleaned, responseType: "blob",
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
