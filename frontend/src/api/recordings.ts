/** فاز ۱۳۷ — API ضبط جلسات، رضایت دوطرفه، متن مکالمه و پروندهٔ یکپارچه */
import { apiClient } from "./client";

export interface RecordingConsentParty {
  user_id: string;
  party_role: "counselor" | "client";
  decision: "granted" | "refused" | "revoked" | "pending";
  decided_at: string | null;
}

export interface RecordingConsentStatus {
  parties: RecordingConsentParty[];
  can_record: boolean;
  blockers: string[];
}

export interface ConsentText {
  version_id: string | null;
  version: number | null;
  title: string | null;
  body: string | null;
  status?: RecordingConsentStatus;
}

export interface RecordingDto {
  id: string;
  case_id: string;
  appointment_id: string | null;
  call_id: string;
  conversation_id: string | null;
  media: "audio" | "video";
  status: "recording" | "completed" | "interrupted" | "discarded" | "expired";
  started_at: string | null;
  stopped_at: string | null;
  duration_sec: number;
  size_bytes: number;
  chunk_count: number;
  mime: string;
  file_id: string | null;
  retention_until: string | null;
  stop_reason: string | null;
  transcript_id: string | null;
  transcript_status: string | null;
  consent?: RecordingConsentStatus;
  finalize_error?: string | null;
}

export interface TranscriptSegment {
  start_ms: number;
  end_ms: number;
  speaker: string | null;
  text: string;
}

export interface TranscriptDto {
  id: string;
  case_id: string;
  recording_id: string | null;
  status: "draft" | "pending_review" | "approved";
  full_text: string | null;
  segments: TranscriptSegment[];
  engine: string | null;
  approved_by: string | null;
  approved_at: string | null;
}

export interface AccessLogRow {
  action: string;
  actor_user_id: string | null;
  result: string;
  ip: string | null;
  created_at: string | null;
}

export interface DossierSession {
  session_id: string;
  session_number: number;
  occurred_at: string | null;
  appointment_id: string | null;
  note_status: string | null;
  note: Record<string, string | null>;
  recording: RecordingDto | null;
  transcript: { id: string; status: string; engine: string | null } | null;
}

export interface CaseDossier {
  case: {
    id: string;
    case_number: string | null;
    status: string;
    applicant_name: string | null;
    primary_counselor: string | null;
  };
  sessions: DossierSession[];
  recordings: RecordingDto[];
  psych_attempts: {
    attempt_id: string;
    test_title: string;
    score: number;
    interpretation_label: string;
    created_at: string | null;
  }[];
  change_history: {
    action: string;
    actor_user_id: string | null;
    created_at: string | null;
    detail: Record<string, unknown> | null;
  }[];
}

export async function fetchConsentText(callId?: string): Promise<ConsentText> {
  const { data } = await apiClient.get<ConsentText>("/recordings/consent-text", {
    params: callId ? { call_id: callId } : undefined,
  });
  return data;
}

export async function submitConsent(callId: string, decision: "granted" | "refused"): Promise<RecordingConsentStatus> {
  const { data } = await apiClient.post<{ decision: string; status: RecordingConsentStatus }>(
    "/recordings/consent", { call_id: callId, decision },
  );
  return data.status;
}

export async function revokeConsent(callId: string): Promise<RecordingConsentStatus> {
  const { data } = await apiClient.post<{ decision: string; status: RecordingConsentStatus }>(
    `/recordings/calls/${callId}/revoke`,
  );
  return data.status;
}

export async function fetchConsentStatus(callId: string): Promise<RecordingConsentStatus> {
  const { data } = await apiClient.get<RecordingConsentStatus>(`/recordings/calls/${callId}/consent-status`);
  return data;
}

export async function startRecording(callId: string, media: "audio" | "video"): Promise<RecordingDto> {
  const { data } = await apiClient.post<RecordingDto>("/recordings/start", { call_id: callId, media });
  return data;
}

export async function stopRecording(recordingId: string): Promise<RecordingDto> {
  const { data } = await apiClient.post<RecordingDto>(`/recordings/${recordingId}/stop`);
  return data;
}

export async function discardRecording(recordingId: string): Promise<RecordingDto> {
  const { data } = await apiClient.post<RecordingDto>(`/recordings/${recordingId}/discard`);
  return data;
}

export async function fetchMyRecordings(): Promise<RecordingDto[]> {
  const { data } = await apiClient.get<RecordingDto[]>("/recordings/mine");
  return data;
}

export async function fetchCaseRecordings(caseId: string): Promise<RecordingDto[]> {
  const { data } = await apiClient.get<RecordingDto[]>(`/recordings/case/${caseId}`);
  return data;
}

export async function fetchRecordingDetail(recordingId: string): Promise<RecordingDto> {
  const { data } = await apiClient.get<RecordingDto>(`/recordings/${recordingId}`);
  return data;
}

export async function fetchAccessLog(recordingId: string): Promise<AccessLogRow[]> {
  const { data } = await apiClient.get<AccessLogRow[]>(`/recordings/${recordingId}/access-log`);
  return data;
}

export async function fetchTranscript(transcriptId: string): Promise<TranscriptDto> {
  const { data } = await apiClient.get<TranscriptDto>(`/recordings/transcripts/${transcriptId}`);
  return data;
}

export async function editTranscript(
  transcriptId: string,
  payload: { full_text?: string; segments?: TranscriptSegment[]; submit?: boolean },
): Promise<TranscriptDto> {
  const { data } = await apiClient.put<TranscriptDto>(`/recordings/transcripts/${transcriptId}`, payload);
  return data;
}

export async function approveTranscript(transcriptId: string): Promise<TranscriptDto> {
  const { data } = await apiClient.post<TranscriptDto>(`/recordings/transcripts/${transcriptId}/approve`);
  return data;
}

export async function fetchCaseDossier(caseId: string): Promise<CaseDossier> {
  const { data } = await apiClient.get<CaseDossier>(`/recordings/case/${caseId}/dossier`);
  return data;
}

/** پخش امن: بلیت کوتاه‌مدت → blob (فقط برای افراد مجاز؛ audit سمت سرور) */
export async function fetchRecordingBlob(fileId: string, mime: string): Promise<string> {
  const { data } = await apiClient.post<{ ticket: string }>(`/files/${fileId}/download-ticket`);
  const base = apiClient.defaults.baseURL ?? "/api/v1";
  const res = await fetch(`${base}/files/${fileId}/download?ticket=${encodeURIComponent(data.ticket)}`);
  if (!res.ok) throw new Error("دریافت فایل ضبط ناموفق بود");
  const blob = await res.blob();
  return URL.createObjectURL(new Blob([blob], { type: mime || "audio/webm" }));
}
