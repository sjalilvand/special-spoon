import { apiClient } from "./client";

export interface VoucherRowItem {
  id: string;
  row_number: number;
  service_kind: "counseling" | "psych_test";
  service_date: string;
  appointment_id: string | null;
  session_id: string | null;
  psych_attempt_id: string | null;
  counselor_name: string | null;
  counselor_confirmed_at: string | null;
  client_confirmed_at: string | null;
  gross_amount: number;
  org_share_amount: number;
  applicant_share_amount: number;
  status: string;
  note: string | null;
}

export interface OrgVoucher {
  id: string;
  organization_id: string;
  organization_name: string | null;
  contract_id: string | null;
  voucher_number: string;
  issue_date: string;
  expiry_date: string | null;
  employee_national_id: string;
  employee_personnel_code: string | null;
  employee_full_name: string;
  patient_full_name: string;
  patient_relation: string;
  patient_relation_label: string;
  patient_mobile: string;
  applicant_id: string | null;
  case_id: string | null;
  case_number: string | null;
  max_sessions: number;
  used_sessions: number;
  remaining_sessions: number;
  max_tests: number;
  used_tests: number;
  remaining_tests: number;
  status: string;
  sms_sent_at: string | null;
  reception_verified_at: string | null;
  note: string | null;
  rows: VoucherRowItem[];
}

export interface CaseTestAssignmentRow {
  id: string;
  case_id: string;
  test_id: string;
  test_title: string;
  test_slug: string;
  estimated_minutes: number | null;
  execution_mode: "in_clinic" | "online_link";
  status: string;
  counselor_note: string | null;
  assigned_at: string | null;
  completed_at: string | null;
  attempt_score: number | null;
  attempt_label: string | null;
}

export const VOUCHER_STATUS_META: Record<string, { label: string; color: "default" | "info" | "warning" | "success" | "error" }> = {
  registered: { label: "ثبت‌شده (منتظر تماس)", color: "warning" },
  contacted: { label: "تماس/پیامک‌شده", color: "info" },
  active: { label: "فعال (در حال درمان)", color: "success" },
  completed: { label: "تکمیل ۱۰ جلسه", color: "default" },
  settled: { label: "تسویه‌شده با سازمان", color: "default" },
  expired: { label: "منقضی", color: "error" },
  cancelled: { label: "ابطال‌شده", color: "error" },
};

export async function fetchOrgVouchers(params: { q?: string; status?: string; page?: number }) {
  const r = await apiClient.get<{ items: OrgVoucher[]; total: number }>("/org-vouchers", { params });
  return r.data;
}

export async function createOrgVoucher(payload: Record<string, unknown>) {
  return (await apiClient.post<OrgVoucher>("/org-vouchers", payload)).data;
}

export async function verifyAndBookVoucher(id: string, payload: Record<string, unknown>) {
  return (await apiClient.post<OrgVoucher>(`/org-vouchers/${id}/verify-and-book`, payload)).data;
}

export async function consumeVoucherRow(id: string, payload: Record<string, unknown>) {
  return (await apiClient.post<OrgVoucher>(`/org-vouchers/${id}/consume-row`, payload)).data;
}

export async function fetchCaseOrgVoucher(caseId: string) {
  return (await apiClient.get<{ voucher: OrgVoucher | null }>(`/cases/${caseId}/org-voucher`)).data.voucher;
}

export async function fetchCaseTestAssignments(caseId: string) {
  return (await apiClient.get<{ items: CaseTestAssignmentRow[] }>(`/cases/${caseId}/test-assignments`)).data.items;
}

export async function assignTestToCase(caseId: string, payload: Record<string, unknown>) {
  return (await apiClient.post(`/cases/${caseId}/test-assignments`, payload)).data;
}
