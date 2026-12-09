// فاز ۱۱۲ — کلاینت API پذیرش سازمانی (سند فرایند پذیرش/رزرو/خدمات)
// فاز ۱۱۳ — شفافیت زنجیرهٔ خدمت: وضعیت درخواست، پرونده، نوبت، آزمون‌های قرارداد
import { apiClient } from "./client";

export interface ContractTestRef {
  id: string;
  slug: string;
  title: string;
}

/** فاز ۱۱۳ب — قرارداد ملاک مجوز (None = قراردادی ثبت نشده) */
export interface ContractInfoRef {
  id: string;
  title: string;
  status: string;
  is_active: boolean;
  valid_from: string;
  valid_to: string | null;
}

export interface ContractPersonRef {
  id: string;
  name: string;
}

export interface ContractLocationRef {
  id: string;
  title: string;
}

export interface IntakePolicy {
  organization_id: string;
  referral_method: string;
  booking_required: boolean;
  require_id_card: boolean;
  require_sms_match: boolean;
  require_file: boolean;
  referral_validity_days: number | null;
  session_cap: number | null;
  note: string | null;
  /** فاز ۱۱۳ — خالی = همهٔ آزمون‌ها باز؛ فهرست = مجازها */
  contract_tests?: ContractTestRef[];
  /** فاز ۱۱۳ب — وضعیت قرارداد ملاک + مشاوران و شعب درگیر */
  contract_info?: ContractInfoRef | null;
  contract_counselors?: ContractPersonRef[];
  contract_locations?: ContractLocationRef[];
}

export interface ReferralBooking {
  has_booking: boolean;
  status: string | null;
  scheduled_at: string | null;
  duration_minutes: number | null;
  location: string | null;
  counselor: string | null;
}

export interface OrgReferral {
  id: string;
  organization_id: string;
  organization_name: string | null;
  applicant_id: string | null;
  applicant_name: string | null;
  applicant_national_id: string | null;
  applicant_mobile: string | null;
  consultation_request_id: string | null;
  /** فاز ۱۱۳ — وضعیت درخواست مشاورهٔ مرتبط (new/in_review/converted/archived) */
  consultation_status: string | null;
  case_id: string | null;
  case_number: string | null;
  booking: ReferralBooking | null;
  /** فاز ۱۱۳ — راهنمای گام بعدی برای کاهش خطای کاربر */
  next_step: string | null;
  referral_no: string;
  referral_date: string | null;
  valid_until: string | null;
  file_name: string | null;
  has_file?: boolean;
  file_scan_status: string | null;
  status: string;
  verify_note: string | null;
  verified_at: string | null;
  accepted_at: string | null;
  created_at: string | null;
  verifications?: ReferralVerification[];
  /** فاز ۱۱۳ — خدمات ثبت‌شده و نوبت‌های پرونده (فقط در جزئیات) */
  services?: ServiceRecord[];
  appointments?: ReferralAppointment[];
}

export interface ReferralAppointment {
  id: string;
  scheduled_at: string | null;
  status: string;
  duration_minutes: number | null;
  location: string | null;
  note: string | null;
}

export interface ReferralVerification {
  id: string;
  method: string;
  result: string;
  note: string | null;
  checked_by: string | null;
  checked_at: string | null;
}

export interface ServiceRecord {
  id: string;
  service_date: string;
  service_type: string;
  session_no: number | null;
  duration_min: number | null;
  status: string;
  note: string | null;
  applicant_id: string | null;
  referral_id: string | null;
  consultation_request_id: string | null;
  counselor_id: string | null;
  /** فاز ۱۱۷ — مشخصات کسانی که خدمت گرفته‌اند + مشاور */
  applicant_name: string | null;
  applicant_national_id: string | null;
  counselor_name: string | null;
}

export interface ServiceReport {
  organization: { id: string; name: string; slug: string };
  referrals_by_status: Record<string, number>;
  service_records_by_status: Record<string, number>;
  service_records_by_type: Record<string, number>;
  distinct_recipients: number;
  completed_sessions: number;
  clinical_note: string;
}

export async function fetchIntakePolicy(orgId: string): Promise<IntakePolicy> {
  const r = await apiClient.get<IntakePolicy>(`/organizations/${orgId}/intake-policy`);
  return r.data;
}

export async function saveIntakePolicy(orgId: string, payload: Partial<IntakePolicy>): Promise<IntakePolicy> {
  const r = await apiClient.put<IntakePolicy>(`/organizations/${orgId}/intake-policy`, payload);
  return r.data;
}

export async function fetchOrgReferrals(orgId: string, status = ""): Promise<OrgReferral[]> {
  const r = await apiClient.get<{ items: OrgReferral[] }>(`/organizations/${orgId}/referrals`, {
    params: status ? { status } : undefined,
  });
  return r.data.items;
}

export async function fetchReferralsWorklist(status = ""): Promise<OrgReferral[]> {
  const r = await apiClient.get<{ items: OrgReferral[] }>("/organization-referrals", {
    params: status ? { status } : undefined,
  });
  return r.data.items;
}

export async function fetchReferral(id: string): Promise<OrgReferral> {
  const r = await apiClient.get<OrgReferral>(`/organization-referrals/${id}`);
  return r.data;
}

export async function createReferral(orgId: string, payload: Record<string, unknown>): Promise<OrgReferral> {
  const r = await apiClient.post<OrgReferral>(`/organizations/${orgId}/referrals`, payload);
  return r.data;
}

export async function verifyReferral(
  id: string,
  payload: { method: string; result: string; note?: string },
): Promise<OrgReferral> {
  const r = await apiClient.post<OrgReferral>(`/organization-referrals/${id}/verify`, payload);
  return r.data;
}

export async function acceptReferral(id: string): Promise<OrgReferral> {
  const r = await apiClient.post<OrgReferral>(`/organization-referrals/${id}/accept`, {});
  return r.data;
}

export async function rejectReferral(id: string, note?: string): Promise<OrgReferral> {
  const r = await apiClient.post<OrgReferral>(`/organization-referrals/${id}/reject`, { note });
  return r.data;
}

export async function uploadReferralFile(id: string, file: File): Promise<{ ok: boolean }> {
  const fd = new FormData();
  fd.append("file", file);
  const r = await apiClient.post(`/organization-referrals/${id}/file`, fd, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return r.data;
}

export async function fetchServiceRecords(orgId: string, referralId?: string): Promise<ServiceRecord[]> {
  const r = await apiClient.get<{ items: ServiceRecord[] }>(`/organizations/${orgId}/service-records`, {
    params: referralId ? { referral_id: referralId } : undefined,
  });
  return r.data.items;
}

export async function createServiceRecord(orgId: string, payload: Record<string, unknown>): Promise<{ id: string }> {
  const r = await apiClient.post<{ id: string }>(`/organizations/${orgId}/service-records`, payload);
  return r.data;
}

export async function fetchServiceReport(orgId: string): Promise<ServiceReport> {
  const r = await apiClient.get<ServiceReport>(`/organizations/${orgId}/service-report`);
  return r.data;
}

/** فاز ۱۱۷ — خروجی اکسل خدمات ارائه‌شده (با مشخصات گیرندگان) */
export async function exportServiceRecordsXlsx(orgId: string, referralId?: string): Promise<void> {
  const r = await apiClient.get(`/organizations/${orgId}/service-records/export.xlsx`, {
    params: referralId ? { referral_id: referralId } : undefined,
    responseType: "blob",
  });
  const url = URL.createObjectURL(r.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "service-records.xlsx";
  a.click();
  URL.revokeObjectURL(url);
}

/** فاز ۱۱۷ — نشانی نامهٔ اداری خدمات (پنجرهٔ جدید؛ چاپ‌آمیز) */
export function serviceLetterUrl(orgId: string, referralId?: string): string {
  const base = `${apiClient.defaults.baseURL ?? ""}/organizations/${orgId}/service-records/letter`.replace(/([^:])\/\//, "$1/");
  const q = referralId ? `?referral_id=${encodeURIComponent(referralId)}` : "";
  return `${base}${q}`;
}
