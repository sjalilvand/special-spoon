// فاز ۱۲۵ — کلاینت تحلیلی: داشبورد رفتار متقاضیان، پروفایل رفتاری، ارزیابی مشاوره‌ها
import { apiClient, paginationOf } from "./client";

export interface TrendPoint { date: string; count: number }

export interface BehaviorDashboard {
  days: number;
  generated_at: string;
  kpis: {
    applicants_total: number;
    applicants_active: number;
    applicants_new_window: number;
    cases_total: number;
    appointments_total: number;
    appointments_done: number;
    no_show_rate: number;
    cancel_rate: number;
    sessions_window: number;
    attempts_window: number;
    consults_new_window: number;
  };
  funnel: {
    applicants: number;
    with_case: number;
    with_session: number;
    with_attempt: number;
    case_rate: number;
    session_rate: number;
  };
  cases_by_status: Record<string, number>;
  appointments_by_status: Record<string, number>;
  segments: { segment: string; label: string; value: number; color: string }[];
  trends: { applicants: TrendPoint[]; cases: TrendPoint[]; sessions: TrendPoint[]; attempts: TrendPoint[] };
  weekday_pattern: { label: string; value: number }[];
  hour_pattern: { label: string; value: number }[];
  referral_sources: { label: string; value: number }[];
  top_risk: {
    id: string;
    full_name: string;
    engagement_score: number;
    segment_label: string;
    days_idle: number;
    risk_flags: string[];
  }[];
}

export interface BehaviorRow {
  id: string;
  full_name: string;
  national_id: string | null;
  mobile: string | null;
  organization_name: string | null;
  status: string;
  record_source: string;
  created_at: string | null;
  cases_count: number;
  cases_active: number;
  appointments_total: number;
  appointments_done: number;
  appointments_cancelled: number;
  appointments_no_show: number;
  appointments_scheduled: number;
  sessions_count: number;
  attempts_count: number;
  attempts_viewed: number;
  consults_count: number;
  consults_accepted: number;
  last_activity_at: string | null;
  days_idle: number;
  engagement_score: number;
  segment: string;
  segment_label: string;
  risk_flags: string[];
}

export interface BehaviorProfile extends BehaviorRow {
  timeline: { type: string; at: string | null; title: string; meta: string | null }[];
  weekday_pattern: { label: string; value: number }[];
  hour_pattern: { label: string; value: number }[];
}

export interface CounselorEvalRow {
  counselor_id: string;
  counselor_name: string;
  appointments_total: number;
  appointments_done: number;
  no_show: number;
  cancelled: number;
  no_show_rate: number;
  cancel_rate: number;
  sessions_count: number;
  clients_count: number;
  avg_session_duration: number | null;
  retained_clients: number;
  retention_rate: number;
  avg_rating: number | null;
  review_count: number;
}

export interface CounselingEvaluation {
  days: number;
  items: CounselorEvalRow[];
  overall: {
    sessions_total: number;
    appointments_total: number;
    no_show_rate: number;
    avg_rating: number | null;
    review_count: number;
    rating_breakdown: Record<string, number>;
  };
}

export async function fetchBehaviorDashboard(days = 90): Promise<BehaviorDashboard> {
  return (await apiClient.get("/analytics/behavior-dashboard", { params: { days } })).data;
}

export async function fetchApplicantsBehavior(params: {
  search?: string; segment?: string; page: number; page_size?: number;
}): Promise<{ items: BehaviorRow[]; total: number; page: number; page_size: number }> {
  const r = await apiClient.get("/analytics/applicants-behavior", { params });
  return { items: r.data, ...paginationOf(r) } as { items: BehaviorRow[]; total: number; page: number; page_size: number };
}

export async function fetchApplicantBehavior(id: string): Promise<BehaviorProfile> {
  return (await apiClient.get(`/analytics/applicants/${id}/behavior`)).data;
}

export async function fetchCounselingEvaluation(days = 90): Promise<CounselingEvaluation> {
  return (await apiClient.get("/analytics/counseling-evaluation", { params: { days } })).data;
}
