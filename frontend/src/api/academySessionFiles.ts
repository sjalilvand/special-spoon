// فاز ۱۰۳ — فایل‌های جلسهٔ دوره (ACAD-02): ویدئو / صوت / PDF / جزوه / زیرنویس / تمرین
// این endpoints روی قرارداد v1 هستند (/api/v1/academy) و از apiClient v2 پنل جدا
// فراخوانی می‌شوند؛ خطای v1 به شکل {detail} است و errDetail همان را می‌خواند.
import axios from "axios";
import { tokenStore } from "../auth/tokenStore";
import { errDetail } from "./client";

export interface SessionFileInfo {
  id: string;
  session_id: string;
  course_id: string;
  kind: string; // video | audio | pdf | handout | subtitle | exercise | other
  title: string;
  original_name: string;
  mime: string;
  size_bytes: number;
  scan_status: string; // clean | quarantined | pending...
  sort_order: number;
  created_at: string | null;
}

const ACADEMY_BASE = "/api/v1/academy";

function authHeaders(): Record<string, string> {
  return tokenStore.accessToken ? { Authorization: `Bearer ${tokenStore.accessToken}` } : {};
}

export async function fetchSessionFiles(courseId: string, sessionId: string): Promise<SessionFileInfo[]> {
  const r = await axios.get(`${ACADEMY_BASE}/courses/${courseId}/sessions/${sessionId}/files`, {
    headers: authHeaders(),
  });
  return (r.data?.files ?? []) as SessionFileInfo[];
}

export async function uploadSessionFiles(
  courseId: string,
  sessionId: string,
  files: File[],
  onProgress?: (pct: number) => void,
): Promise<SessionFileInfo[]> {
  const fd = new FormData();
  for (const f of files) fd.append("files", f, f.name);
  const r = await axios.post(`${ACADEMY_BASE}/courses/${courseId}/sessions/${sessionId}/files`, fd, {
    headers: authHeaders(),
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100));
    },
  });
  return (r.data?.files ?? []) as SessionFileInfo[];
}

export async function deleteSessionFile(fileId: string): Promise<void> {
  await axios.delete(`${ACADEMY_BASE}/session-files/${fileId}`, { headers: authHeaders() });
}

export { errDetail };
