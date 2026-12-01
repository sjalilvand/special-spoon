import SessionMaterialsManager from "../components/SessionMaterialsManager";
import LessonEditor from "../components/LessonEditor";
import CourseCertificateTemplate from "../components/CourseCertificateTemplate";
import ExamWorkbookImport from "../components/ExamWorkbookImport";
// فاز ۳۴ - B33/B34/B35/B36 سند جامع: محتوا، دوره، آزمون و گواهی — روی دسته‌بندی B32
import {
  Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper,
  Snackbar, Alert, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { apiClient, errDetail } from "../api/client";
import { fetchTopics, Topic } from "../api/topics";
import {
  AcademySaleOrder, Certificate, ContentItem, Course, CourseSession, Exam,
  Enrollment, ExamQuestion, createContent, createCourse, createCourseSession, createExam,
  createExamQuestion, deleteContent, deleteCourse, deleteCourseSession, deleteExam,
  deleteExamQuestion, fetchCertificates, fetchContents, fetchCourses, fetchEnrollments,
  fetchExamQuestions, fetchExams, fetchSales, issueCertificate, revokeCertificate, updateContent,
  updateCourse, updateCourseSession, updateEnrollment, updateExam, updateExamQuestion, verifyCertificate,
} from "../api/learning";

type MutVars = { kind: string; id?: string; payload?: Record<string, unknown> };

const fa = (n: number | null | undefined) =>
  n === null || n === undefined ? "—" : n.toLocaleString("fa-IR");

const statusChip = (s: string) => {
  const map: Record<string, { label: string; color: "success" | "default" | "warning" | "error" | "info" }> = {
    published: { label: "منتشرشده", color: "success" },
    draft: { label: "پیش‌نویس", color: "default" },
    pending: { label: "در انتظار پرداخت", color: "warning" },
    active: { label: "فعال", color: "success" },
    completed: { label: "تکمیل", color: "info" },
    cancelled: { label: "لغو", color: "error" },
    passed: { label: "قبول", color: "success" },
    failed: { label: "مردود", color: "error" },
    in_progress: { label: "در جریان", color: "warning" },
    issued: { label: "صادرشده", color: "info" },
    settled: { label: "تسویه", color: "success" },
  };
  const it = map[s] ?? { label: s, color: "default" as const };
  return <Chip size="small" label={it.label} color={it.color} variant="outlined" />;
};

export default function LearningPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [enrollCourse, setEnrollCourse] = useState<Course | null>(null);
  const [sessionCourse, setSessionCourse] = useState<Course | null>(null);
  const [editCourse, setEditCourse] = useState<Course | null>(null);
  const [editExam, setEditExam] = useState<Exam | null>(null);
  const [questionExam, setQuestionExam] = useState<Exam | null>(null);
  const [issueOpen, setIssueOpen] = useState(false);
  const [verifyNumber, setVerifyNumber] = useState("");
  const [verifyResult, setVerifyResult] = useState<string | null>(null);

  const topics = useQuery({ queryKey: ["topics"], queryFn: () => fetchTopics(true) });
  const contents = useQuery({ queryKey: ["contents"], queryFn: () => fetchContents(true), enabled: tab === 0 });
  const courses = useQuery({ queryKey: ["courses"], queryFn: () => fetchCourses(true), enabled: tab === 1 || tab === 2 || tab === 3 });
  const exams = useQuery({ queryKey: ["exams"], queryFn: () => fetchExams(true), enabled: tab === 2 });
  const certificates = useQuery({ queryKey: ["certificates"], queryFn: () => fetchCertificates(), enabled: tab === 3 });
  const sales = useQuery({ queryKey: ["sales"], queryFn: () => fetchSales(), enabled: tab === 4 });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["contents"] });
    qc.invalidateQueries({ queryKey: ["courses"] });
    qc.invalidateQueries({ queryKey: ["exams"] });
    qc.invalidateQueries({ queryKey: ["certificates"] });
    qc.invalidateQueries({ queryKey: ["enrollments"] });
    qc.invalidateQueries({ queryKey: ["exam-questions"] });
    qc.invalidateQueries({ queryKey: ["sales"] });
  };

  // محتوا
  const contentMut = useMutation<unknown, Error, MutVars>({
    mutationFn: ({ kind, id, payload }) => {
      if (kind === "create") return createContent(payload!);
      if (kind === "update") return updateContent(id!, payload!);
      return deleteContent(id!);
    },
    onSuccess: (_d, v) => { invalidate(); setCreateOpen(false); setOkMsg(v.kind === "delete" ? "محتوا حذف شد" : "محتوا ذخیره شد"); },
    onError: (e) => setError(errDetail(e)),
  });

  // دوره
  const courseMut = useMutation<unknown, Error, MutVars>({
    mutationFn: ({ kind, id, payload }) => {
      if (kind === "create") return createCourse(payload!);
      if (kind === "update") return updateCourse(id!, payload!);
      if (kind === "delete") return deleteCourse(id!);
      if (kind === "session") return createCourseSession(id!, payload!);
      if (kind === "edit-session")
        return updateCourseSession(
          id!,
          (payload as { session_id: string }).session_id,
          (payload as { fields: Record<string, unknown> }).fields,
        );
      return deleteCourseSession(id!, (payload as { session_id: string }).session_id);
    },
    onSuccess: (_d, v) => {
      invalidate(); setCreateOpen(false); setSessionCourse(null);
      setOkMsg(v.kind === "delete" ? "دوره حذف شد" : v.kind === "session" ? "جلسه افزوده شد" : "ذخیره شد");
    },
    onError: (e) => setError(errDetail(e)),
  });

  // آزمون
  async function downloadExamReport(id: string) {
    try {
      const result = await apiClient.get<Blob>(`/exams/${id}/report.xlsx`, { responseType: "blob" });
      const url = URL.createObjectURL(result.data);
      const link = document.createElement("a");
      link.href = url; link.download = `exam-${id}.xlsx`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch (err) {
      setError(errDetail(err));
    }
  }
  const examMut = useMutation<unknown, Error, MutVars>({
    mutationFn: ({ kind, id, payload }) => {
      if (kind === "create") return createExam(payload!);
      if (kind === "update") return updateExam(id!, payload!);
      if (kind === "delete") return deleteExam(id!);
      if (kind === "question") return createExamQuestion(id!, payload!);
      return deleteExamQuestion(id!, (payload as { question_id: string }).question_id);
    },
    onSuccess: (_d, v) => {
      invalidate(); setCreateOpen(false); setQuestionExam(null);
      setOkMsg(v.kind === "delete" ? "آزمون حذف شد" : v.kind === "question" ? "سؤال افزوده شد (پاسخ صحیح فقط سمت سرور)" : "ذخیره شد");
    },
    onError: (e) => setError(errDetail(e)),
  });

  const enrollmentMut = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) => updateEnrollment(id, { status }),
    onSuccess: (d) => {
      invalidate();
      setOkMsg(d.certificates?.length ? "ثبت‌نام به‌روزرسانی شد؛ گواهی دوره صادر شد" : "ثبت‌نام به‌روزرسانی شد");
    },
    onError: (e) => setError(errDetail(e)),
  });

  const certMut = useMutation<unknown, Error, MutVars>({
    mutationFn: ({ kind, id, payload }) => {
      if (kind === "issue") return issueCertificate(payload!);
      return revokeCertificate(id!, (payload as { reason?: string })?.reason);
    },
    onSuccess: (d, v) => {
      invalidate(); setIssueOpen(false);
      const existed = (d as { already_existed?: boolean } | undefined)?.already_existed ?? false;
      setOkMsg(v.kind === "issue"
        ? (existed ? "گواهی تکراری بود؛ گواهی موجود برگردانده شد" : "گواهی صادر شد")
        : "گواهی باطل شد (verify عمومی نامعتبر می‌شود)");
    },
    onError: (e) => setError(errDetail(e)),
  });

  const doVerify = async () => {
    setVerifyResult(null);
    try {
      const res = await verifyCertificate(verifyNumber.trim());
      setVerifyResult(res.valid
        ? `معتبر ✓ ${res.title} — ${res.holder_name ?? ""}`
        : "نامعتبر — این گواهی باطل شده است");
    } catch (e) {
      setVerifyResult(errDetail(e));
    }
  };

  const topicsList = topics.data ?? [];

  return (
    <Stack spacing={2}>
      <Box display="flex" alignItems="center" gap={1.5} flexWrap="wrap">
        <Typography variant="h6" fontWeight={800}>محتوا و دوره‌ها (B33–B36) + فروش آکادمی</Typography>
        <Chip size="small" label="روی دسته‌بندی B32" variant="outlined" />
        <Box flexGrow={1} />
        {tab === 0 && <Button variant="contained" onClick={() => setCreateOpen(true)}>محتوای جدید</Button>}
        {tab === 1 && <Button variant="contained" onClick={() => setCreateOpen(true)}>دوره جدید</Button>}
        {tab === 2 && <Button variant="contained" onClick={() => setCreateOpen(true)}>آزمون جدید</Button>}
        {tab === 3 && <Button variant="contained" onClick={() => setIssueOpen(true)}>صدور گواهی</Button>}
      </Box>

      <Paper sx={{ p: 1.5 }}>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
          <Tab label="محتوا (B33)" onClick={() => setTab(0)} />
          <Tab label="دوره‌ها (B34)" onClick={() => setTab(1)} />
          <Tab label="آزمون‌ها (B35)" onClick={() => setTab(2)} />
          <Tab label="گواهی‌ها (B36)" onClick={() => setTab(3)} />
          <Tab label="فروش آکادمی" onClick={() => setTab(4)} />
        </Stack>
      </Paper>

      {/* ---------------- B33 محتوا ---------------- */}
      {tab === 0 && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>عنوان</TableCell><TableCell>slug</TableCell><TableCell>دسته</TableCell>
                <TableCell>وضعیت</TableCell><TableCell>انتشار</TableCell><TableCell> </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(contents.data ?? []).map((c: ContentItem) => (
                <TableRow key={c.id}>
                  <TableCell>{c.title}</TableCell>
                  <TableCell><code>{c.slug}</code></TableCell>
                  <TableCell>{c.topic_name ?? "—"}</TableCell>
                  <TableCell>{statusChip(c.status)}</TableCell>
                  <TableCell>{c.published_at ? c.published_at.slice(0, 10) : "—"}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      <Button size="small" variant="outlined"
                        disabled={c.status === "published"}
                        onClick={() => contentMut.mutate({ kind: "update", id: c.id, payload: { status: "published" } })}>
                        انتشار
                      </Button>
                      <Button size="small" color="error"
                        onClick={() => contentMut.mutate({ kind: "delete", id: c.id })}>
                        حذف
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {!contents.data?.length && <TableRow><TableCell colSpan={6}>موردی نیست</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* ---------------- B34 دوره‌ها ---------------- */}
      {tab === 1 && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>عنوان</TableCell><TableCell>دسته</TableCell><TableCell>قیمت</TableCell>
                <TableCell>ظرفیت</TableCell><TableCell>وضعیت</TableCell><TableCell>جلسات</TableCell><TableCell> </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(courses.data ?? []).map((c: Course) => (
                <TableRow key={c.id}>
                  <TableCell>{c.title}</TableCell>
                  <TableCell>{c.topic_name ?? "—"}</TableCell>
                  <TableCell>{c.is_free ? "رایگان" : `${fa(c.price_amount)} ریال`}</TableCell>
                  <TableCell>{c.capacity ? `${fa(c.enrolled_count ?? 0)}/${fa(c.capacity)}` : "بی‌نهایت"}</TableCell>
                  <TableCell>{statusChip(c.status)}</TableCell>
                  <TableCell>{fa(c.sessions?.length ?? 0)} جلسه</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                      <Button size="small" variant="outlined"
                        disabled={c.status === "published"}
                        onClick={() => courseMut.mutate({ kind: "update", id: c.id, payload: { status: "published" } })}>
                        انتشار
                      </Button>
                      <Button size="small" onClick={() => setEditCourse(c)}>ویرایش</Button>
                      <Button size="small" onClick={() => setSessionCourse(c)}>جلسات و ویدیو</Button>
                      <Button size="small" onClick={() => setEnrollCourse(c)}>ثبت‌نام‌ها</Button>
                      <Button size="small" color="error"
                        onClick={() => courseMut.mutate({ kind: "delete", id: c.id })}>حذف</Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {!courses.data?.length && <TableRow><TableCell colSpan={7}>موردی نیست</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* ---------------- B35 آزمون‌ها ---------------- */}
      {tab === 2 && (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>عنوان</TableCell><TableCell>دوره مرتبط</TableCell><TableCell>سؤال</TableCell>
                <TableCell>حد قبولی</TableCell><TableCell>سقف تلاش</TableCell><TableCell>وضعیت</TableCell><TableCell> </TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(exams.data ?? []).map((e: Exam) => (
                <TableRow key={e.id}>
                  <TableCell>{e.title}</TableCell>
                  <TableCell>{e.course_title ?? "مستقل"}</TableCell>
                  <TableCell>{fa(e.question_count ?? 0)}</TableCell>
                  <TableCell>{fa(e.pass_percent)}٪</TableCell>
                  <TableCell>{e.max_attempts === null ? "نامحدود" : fa(e.max_attempts)}</TableCell>
                  <TableCell>{statusChip(e.status)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      <Button size="small" variant="outlined"
                        disabled={e.status === "published"}
                        onClick={() => examMut.mutate({ kind: "update", id: e.id, payload: { status: "published" } })}>
                        انتشار
                      </Button>
                      <Button size="small" onClick={() => setEditExam(e)}>ویرایش</Button>
                      <Button size="small" onClick={() => setQuestionExam(e)}>سؤال‌ها</Button>
                      <Button size="small" onClick={() => void downloadExamReport(e.id)}>گزارش اکسل</Button>
                      <Button size="small" color="error"
                        onClick={() => examMut.mutate({ kind: "delete", id: e.id })}>حذف</Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
              {!exams.data?.length && <TableRow><TableCell colSpan={7}>موردی نیست</TableCell></TableRow>}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* ---------------- B36 گواهی‌ها ---------------- */}
      {tab === 3 && (
        <Stack spacing={2}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="subtitle2" fontWeight={700} mb={1}>اعتبارسنجی عمومی گواهی (شماره یکتا)</Typography>
            <Stack direction="row" spacing={1}>
              <TextField size="small" placeholder="CERT-1404-000001" value={verifyNumber}
                onChange={(e) => setVerifyNumber(e.target.value)} sx={{ maxWidth: 320 }} />
              <Button variant="outlined" onClick={doVerify} disabled={verifyNumber.trim().length < 4}>
                بررسی
              </Button>
            </Stack>
            {verifyResult && <Alert severity={verifyResult.startsWith("معتبر") ? "success" : "warning"} sx={{ mt: 1 }}>{verifyResult}</Alert>}
          </Paper>
          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>شماره</TableCell><TableCell>عنوان</TableCell><TableCell>دارنده</TableCell>
                  <TableCell>وضعیت</TableCell><TableCell> </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(certificates.data ?? []).map((c: Certificate) => (
                  <TableRow key={c.id}>
                    <TableCell><code>{c.certificate_number}</code></TableCell>
                    <TableCell>{c.title}</TableCell>
                    <TableCell>{c.holder_name ?? c.user_id.slice(0, 8)}</TableCell>
                    <TableCell>{c.revoked ? <Chip size="small" label="باطل‌شده" color="error" /> : <Chip size="small" label="معتبر" color="success" />}</TableCell>
                    <TableCell>
                      {!c.revoked && (
                        <Button size="small" color="error"
                          onClick={() => certMut.mutate({ kind: "revoke", id: c.id, payload: { reason: "ابطال دستی مدیر" } })}>
                          ابطال
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {!certificates.data?.length && <TableRow><TableCell colSpan={5}>موردی نیست</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}

      {/* ---------------- فاز ۸۶ - فروش آکادمی ---------------- */}
      {tab === 4 && (
        <Stack spacing={2}>
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4,1fr)" }, gap: 1.5 }}>
            {[
              { label: "درآمد تأییدشده", value: `${fa(sales.data?.summary.paid_total ?? 0)} ریال`, color: "#2e7d32" },
              { label: "سفارش پرداخت‌شده", value: fa(sales.data?.summary.paid_count ?? 0), color: "#556b2f" },
              { label: "در انتظار پرداخت", value: fa(sales.data?.summary.pending_count ?? 0), color: "#ed6c02" },
              { label: "ناموفق/لغوشده", value: fa((sales.data?.summary.failed_count ?? 0) + (sales.data?.summary.cancelled_count ?? 0)), color: "#d32f2f" },
            ].map((c) => (
              <Paper key={c.label} sx={{ p: 2, textAlign: "center" }}>
                <Typography variant="caption" color="text.secondary">{c.label}</Typography>
                <Typography variant="h6" fontWeight={800} sx={{ color: c.color, mt: 0.5 }}>{c.value}</Typography>
              </Paper>
            ))}
          </Box>
          <TableContainer component={Paper}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>سفارش</TableCell><TableCell>نوع</TableCell><TableCell>خریدار</TableCell>
                  <TableCell>ردیف‌ها</TableCell><TableCell>مبلغ</TableCell><TableCell>وضعیت</TableCell>
                  <TableCell>درگاه</TableCell><TableCell>فاکتور</TableCell><TableCell>تاریخ</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(sales.data?.items ?? []).map((o: AcademySaleOrder) => (
                  <TableRow key={o.id}>
                    <TableCell><code>{o.order_number}</code></TableCell>
                    <TableCell>{o.kind === "course" ? "دوره" : "آزمون"}</TableCell>
                    <TableCell>{o.buyer.display_name ?? o.buyer.mobile ?? "—"}<br />
                      <Typography variant="caption" color="text.secondary" dir="ltr">{o.buyer.mobile ?? ""}</Typography>
                    </TableCell>
                    <TableCell>
                      {o.items.length
                        ? o.items.map((it) => it.title).join(" + ")
                        : (o.kind === "exam" ? "دسترسی آزمون" : "—")}
                    </TableCell>
                    <TableCell>{fa(o.payable_amount)} ریال</TableCell>
                    <TableCell>{statusChip(o.status)}</TableCell>
                    <TableCell>{o.payment ? `${o.payment.gateway} (${o.payment.status === "success" ? "موفق" : o.payment.status === "failed" ? "ناموفق" : "در جریان"})` : "—"}</TableCell>
                    <TableCell><code>{o.invoice_number ?? "—"}</code></TableCell>
                    <TableCell>{o.created_at ? o.created_at.slice(0, 10) : "—"}</TableCell>
                  </TableRow>
                ))}
                {!sales.data?.items?.length && <TableRow><TableCell colSpan={9}>فروشی ثبت نشده است</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Stack>
      )}

      {/* ---------------- دیالوگ ایجاد محتوا/دوره/آزمون ---------------- */}
      <CreateDialog
        open={createOpen}
        tab={tab}
        topics={topicsList}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => {
          if (tab === 0) contentMut.mutate({ kind: "create", payload });
          else if (tab === 1) courseMut.mutate({ kind: "create", payload });
          else examMut.mutate({ kind: "create", payload });
        }}
      />

      {/* ویرایش دوره (فاز ۸۶) */}
      {editCourse && (
        <EditCourseDialog
          course={editCourse}
          topics={topicsList}
          onClose={() => setEditCourse(null)}
          onSubmit={(payload) => courseMut.mutate({ kind: "update", id: editCourse.id, payload })}
        />
      )}

      {/* جلسات دوره */}
      {sessionCourse && (
        <SessionsDialog course={sessionCourse} onClose={() => setSessionCourse(null)}
          onAdd={(payload) => courseMut.mutate({ kind: "session", id: sessionCourse.id, payload })}
          onEdit={(sessionId, fields) => courseMut.mutate({ kind: "edit-session", id: sessionCourse.id, payload: { session_id: sessionId, fields } })}
          onDelete={(sessionId) => courseMut.mutate({ kind: "del-session", id: sessionCourse.id, payload: { session_id: sessionId } })}
        />
      )}

      {/* ثبت‌نام‌های دوره */}
      {enrollCourse && (
        <EnrollmentsDialog course={enrollCourse} onClose={() => setEnrollCourse(null)}
          onSetStatus={(id, status) => enrollmentMut.mutate({ id, status })}
        />
      )}

      {editExam && <ExamSettingsDialog exam={editExam} courses={courses.data ?? []}
        onClose={() => setEditExam(null)}
        onSave={(payload) => examMut.mutate({ kind: "update", id: editExam.id, payload }, { onSuccess: () => setEditExam(null) })} />}

      {/* سؤال‌های آزمون */}
      {questionExam && (
        <QuestionsDialog exam={questionExam} onClose={() => setQuestionExam(null)}
          onAdd={(payload) => examMut.mutate({ kind: "question", id: questionExam.id, payload })}
          onDelete={(qid) => examMut.mutate({ kind: "del-question", id: questionExam.id, payload: { question_id: qid } })}
        />
      )}

      {/* صدور گواهی دستی */}
      <IssueDialog open={issueOpen} courses={courses.data ?? []} exams={exams.data ?? []}
        onClose={() => setIssueOpen(false)}
        onSubmit={(payload) => certMut.mutate({ kind: "issue", payload })}
      />

      <Snackbar open={!!error} autoHideDuration={6000} onClose={() => setError(null)}>
        <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>
      </Snackbar>
      <Snackbar open={!!okMsg} autoHideDuration={4000} onClose={() => setOkMsg(null)}>
        <Alert severity="success" onClose={() => setOkMsg(null)}>{okMsg}</Alert>
      </Snackbar>
    </Stack>
  );
}

// ---------------------------------------------------------------- دیالوگ ایجاد
function CreateDialog({ open, tab, topics, onClose, onSubmit }: {
  open: boolean;
  tab: number;
  topics: Topic[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [slug, setSlug] = useState("");
  const [title, setTitle] = useState("");
  const [topicId, setTopicId] = useState("");
  const [body, setBody] = useState("");
  const [price, setPrice] = useState("0");
  const [capacity, setCapacity] = useState("");
  const [summary, setSummary] = useState("");
  const [cover, setCover] = useState("");
  const [trailer, setTrailer] = useState("");
  const [passPercent, setPassPercent] = useState("60");
  const [maxAttempts, setMaxAttempts] = useState("3");
  const [duration, setDuration] = useState("30");
  const label = tab === 0 ? "محتوای جدید" : tab === 1 ? "دوره جدید (آکادمی رز)" : "آزمون جدید";

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const base: Record<string, unknown> = { slug: slug.trim(), title: title.trim() };
    if (topicId) base.topic_id = topicId;
    if (tab === 0) base.body = body;
    if (tab === 1) {
      base.price_amount = Number(price) || 0;
      if (capacity) base.capacity = Number(capacity);
      if (summary.trim()) base.summary = summary.trim();
      if (cover.trim()) base.cover_image_url = cover.trim();
      if (trailer.trim()) base.trailer_url = trailer.trim();
    }
    if (tab === 2) {
      base.pass_percent = Number(passPercent);
      base.max_attempts = maxAttempts === "" ? null : Number(maxAttempts);
      base.duration_minutes = duration === "" ? null : Number(duration);
      base.questions_per_attempt = 20;
      base.cooldown_minutes = 1440;
    }
    onSubmit(base);
    setSlug(""); setTitle(""); setTopicId(""); setBody(""); setPrice("0"); setCapacity("");
    setSummary(""); setCover(""); setTrailer("");
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>{label} — اتصال به دسته موضوعی B32</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField required label="slug (لاتین کوچک)" value={slug} onChange={(e) => setSlug(e.target.value)} />
            <TextField required label="عنوان" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField select label="دسته موضوعی (اختیاری)" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <MenuItem value="">— بدون دسته —</MenuItem>
              {topics.map((t) => <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>)}
            </TextField>
            {tab === 0 && (
              <TextField label="متن" value={body} onChange={(e) => setBody(e.target.value)} multiline minRows={4} />
            )}
            {tab === 1 && (
              <>
                <TextField label="خلاصه ویترین (حداکثر ۵۰۰ نویسه)" value={summary}
                  onChange={(e) => setSummary(e.target.value)} multiline minRows={2} />
                <TextField label="آدرس تصویر جلد (اختیاری — برای ویترین آکادمی)" value={cover}
                  onChange={(e) => setCover(e.target.value)} dir="ltr"
                  placeholder="https://... یا /api/v1/site-content/images/..." />
                <TextField label="آدرس ویدیوی معرفی/تریلر (اختیاری — mp4 یا embed آپارات)" value={trailer}
                  onChange={(e) => setTrailer(e.target.value)} dir="ltr" />
                <TextField label="قیمت (ریال — ۰ = رایگان)" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
                <TextField label="ظرفیت (خالی = بی‌نهایت)" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
              </>
            )}
            {tab === 2 && (
              <>
                <TextField label="حد قبولی (٪)" type="number" value={passPercent} onChange={(e) => setPassPercent(e.target.value)} />
                <TextField label="سقف تلاش" type="number" value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} />
                <TextField label="مدت (دقیقه)" type="number" value={duration} onChange={(e) => setDuration(e.target.value)} />
              </>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained">ایجاد</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- جلسات دوره (فاز ۸۶: ویدیو)
function SessionsDialog({ course, onClose, onAdd, onEdit, onDelete }: {
  course: Course;
  onClose: () => void;
  onAdd: (payload: Record<string, unknown>) => void;
  onEdit: (sessionId: string, fields: Record<string, unknown>) => void;
  onDelete: (sessionId: string) => void;
}) {
  const [body, setBody] = useState("");
  const [sequential, setSequential] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [published, setPublished] = useState(true);
  const [required, setRequired] = useState(false);
  const [isFree, setIsFree] = useState(false);
  const [releaseDays, setReleaseDays] = useState("0");
  const [desc, setDesc] = useState("");
  const [materialSession, setMaterialSession] = useState<CourseSession | null>(null);
  const [editing, setEditing] = useState<CourseSession | null>(null);
  const qc = useQueryClient();
  const sessionsQuery = useQuery({
    queryKey: ["courses"],
    queryFn: () => fetchCourses(true),
    select: (data: Course[]) => data.find((c) => c.id === course.id)?.sessions ?? [],
  });
  const reorder = useMutation({
    mutationFn: (ids: string[]) => apiClient.put(`/courses/${course.id}/session-order`, { session_ids: ids }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["courses"] }),
  });
  function moveSession(from: string, to: string) {
    if (from === to || reorder.isPending) return;
    const ids = (sessionsQuery.data ?? []).map((session) => session.id);
    const source = ids.indexOf(from);
    const target = ids.indexOf(to);
    if (source < 0 || target < 0) return;
    ids.splice(source, 1);
    ids.splice(target, 0, from);
    reorder.mutate(ids);
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      title: title.trim(),
      duration_minutes: 90,
      is_free: isFree,
      is_required: required,
      published,
      body_html: body,
      sequential,
      release_after_days: Number(releaseDays) || 0,
    };
    if (when) payload.session_date = new Date(when).toISOString();
    if (videoUrl.trim()) payload.video_url = videoUrl.trim();
    if (desc.trim()) payload.description = desc.trim();
    onAdd(payload);
    setBody(""); setSequential(false);
    setTitle(""); setWhen(""); setVideoUrl(""); setIsFree(false); setRequired(false); setPublished(true); setReleaseDays("0"); setDesc("");
    void qc;
  };
  const submitEdit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    onEdit(editing.id, {
      title: editing.title,
      duration_minutes: editing.duration_minutes,
      video_url: editing.video_url ?? "",
      is_free: !!editing.is_free,
      is_required: !!editing.is_required,
      published: editing.published !== false,
      body_html: editing.body_html ?? "",
      sequential: !!editing.sequential,
      release_after_days: editing.release_after_days ?? 0,
      description: editing.description ?? "",
    });
    setEditing(null);
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>
          جلسات و ویدیوهای دوره «{course.title}»{" "}
          <Chip size="small" label="پخش فقط برای خریدار یا جلسهٔ رایگان" variant="outlined" />
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            {reorder.error && <Alert severity="error">{errDetail(reorder.error)}</Alert>}
            <Typography variant="body2">ردیف‌ها را بکشید یا با دکمه‌های بالا و پایین جابه‌جا کنید.</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>عنوان</TableCell><TableCell>ویدیو</TableCell><TableCell>رایگان</TableCell>
                  <TableCell>انتشار پس از خرید</TableCell><TableCell> </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(sessionsQuery.data ?? []).map((s: CourseSession, index, all) => (
                  <TableRow key={s.id} onDragOver={(event) => event.preventDefault()} onDrop={(event) => {
                    event.preventDefault();
                    if (dragging) moveSession(dragging, s.id);
                    setDragging(null);
                  }}>
                    <TableCell>
                      <Stack direction="row" alignItems="center" spacing={1}>
                        <Box draggable={!reorder.isPending} onDragStart={(event) => {
                          event.dataTransfer.setData("text/plain", s.id);
                          setDragging(s.id);
                        }} onDragEnd={() => setDragging(null)} sx={{ cursor: "grab" }}>⠿</Box>
                        {s.title} {s.published === false && <Chip size="small" label="پیش‌نویس" />}
                        <Button size="small" disabled={!index || reorder.isPending} aria-label="انتقال به بالا" onClick={() => moveSession(s.id, all[index - 1].id)}>↑</Button>
                        <Button size="small" disabled={index === all.length - 1 || reorder.isPending} aria-label="انتقال به پایین" onClick={() => moveSession(s.id, all[index + 1].id)}>↓</Button>
                      </Stack>
                    </TableCell>
                    <TableCell>{s.video_url ? <Chip size="small" color="success" label="دارد" variant="outlined" /> : <Chip size="small" label="—" variant="outlined" />}</TableCell>
                    <TableCell>{s.is_free ? <Chip size="small" color="warning" label="پیش‌نمایش" /> : "—"}</TableCell>
                    <TableCell>{(s.release_after_days ?? 0) > 0 ? `${fa(s.release_after_days)} روز` : "بلافاصله"}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5}>
                        <Button size="small" onClick={() => setEditing(s)}>ویرایش</Button>
                        <Button size="small" onClick={() => setMaterialSession(s)}>منابع جلسه</Button>
                        <Button size="small" color="error" onClick={() => onDelete(s.id)}>حذف</Button>
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
                {!sessionsQuery.data?.length && <TableRow><TableCell colSpan={5}>جلسه‌ای ثبت نشده</TableCell></TableRow>}
              </TableBody>
            </Table>
            <TextField required label="عنوان جلسه" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField label="ویدیوی جلسه — آدرس mp4 یا embed آپارات/یوتیوب (برای دورهٔ ویدیویی)" value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)} dir="ltr"
              placeholder="https://www.aparat.com/video/video/embed/... یا https://.../lesson-01.mp4" />
            <Stack direction="row" spacing={2} alignItems="center" useFlexGap flexWrap="wrap">
              <Button variant={isFree ? "contained" : "outlined"} size="small"
                color={isFree ? "warning" : "primary"}
                onClick={() => setIsFree(!isFree)}>
                {isFree ? "پیش‌نمایش رایگان ✓" : "پیش‌نمایش رایگان؟"}
              </Button>
              <TextField label="انتشار پلکانی (روز پس از خرید — ۰ = بلافاصله)" type="number"
                value={releaseDays} onChange={(e) => setReleaseDays(e.target.value)} size="small" sx={{ width: 320 }} />
            </Stack>
            <Button variant="outlined" onClick={() => setPublished(!published)}>
              {published ? "جلسه پس از ذخیره منتشر است" : "جلسه پیش‌نویس است"}
            </Button>
            <LessonEditor value={body} onChange={setBody} />
            <Button variant={sequential ? "contained" : "outlined"} onClick={() => setSequential(!sequential)}>
              {sequential ? "قفل مرحله‌ای فعال است" : "فعال‌کردن قفل مرحله‌ای"}
            </Button>
            <Button variant={required ? "contained" : "outlined"} onClick={() => setRequired(!required)}>
              {required ? "جلسه اجباری برای آزمون" : "جلسه اختیاری"}
            </Button>
            <TextField label="توضیح جلسه (اختیاری)" value={desc} onChange={(e) => setDesc(e.target.value)} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>بستن</Button>
          <Button type="submit" variant="contained">افزودن جلسه</Button>
        </DialogActions>
      </form>

      {/* ویرایش جلسه */}
      <Dialog open={!!editing} onClose={() => setEditing(null)} maxWidth="sm" fullWidth>
        {editing && (
          <form onSubmit={submitEdit}>
            <DialogTitle>ویرایش جلسه «{editing.title}»</DialogTitle>
            <DialogContent>
              <Stack spacing={2} mt={1}>
                <Button variant="outlined" onClick={() => setEditing({ ...editing, published: editing.published === false })}>
                  {editing.published === false ? "جلسه پیش‌نویس است" : "جلسه منتشر است"}
                </Button>
                <LessonEditor value={editing.body_html ?? ""} onChange={(value) => setEditing({ ...editing, body_html: value })} />
                <Button variant={editing.sequential ? "contained" : "outlined"}
                  onClick={() => setEditing({ ...editing, sequential: !editing.sequential })}>
                  {editing.sequential ? "قفل مرحله‌ای فعال است" : "فعال‌کردن قفل مرحله‌ای"}
                </Button>
                <Button variant={editing.is_required ? "contained" : "outlined"}
                  onClick={() => setEditing({ ...editing, is_required: !editing.is_required })}>
                  {editing.is_required ? "جلسه اجباری برای آزمون" : "جلسه اختیاری"}
                </Button>
                <TextField label="عنوان" value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                <TextField label="آدرس ویدیو (mp4 یا embed)" value={editing.video_url ?? ""} dir="ltr"
                  onChange={(e) => setEditing({ ...editing, video_url: e.target.value })} />
                <Button variant={editing.is_free ? "contained" : "outlined"} size="small"
                  color={editing.is_free ? "warning" : "primary"}
                  onClick={() => setEditing({ ...editing, is_free: !editing.is_free })}>
                  {editing.is_free ? "پیش‌نمایش رایگان ✓" : "پیش‌نمایش رایگان؟"}
                </Button>
                <TextField label="انتشار پلکانی (روز پس از خرید)" type="number"
                  value={editing.release_after_days ?? 0}
                  onChange={(e) => setEditing({ ...editing, release_after_days: Number(e.target.value) || 0 })} />
                <TextField label="توضیح" value={editing.description ?? ""}
                  onChange={(e) => setEditing({ ...editing, description: e.target.value })} multiline minRows={2} />
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setEditing(null)}>انصراف</Button>
              <Button type="submit" variant="contained">ذخیره</Button>
            </DialogActions>
          </form>
        )}
      </Dialog>
      {materialSession && (
        <Dialog open onClose={() => setMaterialSession(null)} fullWidth maxWidth="md">
          <DialogTitle>منابع جلسه «{materialSession.title}»</DialogTitle>
          <DialogContent><SessionMaterialsManager key={materialSession.id} sessionId={materialSession.id} /></DialogContent>
          <DialogActions><Button onClick={() => setMaterialSession(null)}>بستن</Button></DialogActions>
        </Dialog>
      )}
    </Dialog>
  );
}

// ---------------------------------------------------------------- ویرایش دوره (فاز ۸۶)
function EditCourseDialog({ course, topics, onClose, onSubmit }: {
  course: Course;
  topics: Topic[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(course.title);
  const [summary, setSummary] = useState(course.summary ?? "");
  const [description, setDescription] = useState(course.description ?? "");
  const [price, setPrice] = useState(String(course.price_amount));
  const [capacity, setCapacity] = useState(course.capacity != null ? String(course.capacity) : "");
  const [cover, setCover] = useState(course.cover_image_url ?? "");
  const [trailer, setTrailer] = useState(course.trailer_url ?? "");
  const [instructor, setInstructor] = useState(course.instructor_username ?? "");
  const [certificateTemplate, setCertificateTemplate] = useState(course.certificate_template ?? "");
  const [topicId, setTopicId] = useState(course.topic_id ?? "");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = {
      title: title.trim(),
      summary: summary.trim() || null,
      description: description.trim() || null,
      price_amount: Number(price) || 0,
      cover_image_url: cover.trim(),
      trailer_url: trailer.trim(),
      instructor_username: instructor.trim() || null,
      certificate_template: certificateTemplate.trim() || null,
    };
    if (capacity) payload.capacity = Number(capacity);
    if (topicId) payload.topic_id = topicId;
    onSubmit(payload);
  };
  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>ویرایش دوره «{course.title}»</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField required label="عنوان" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField label="خلاصه ویترین" value={summary} onChange={(e) => setSummary(e.target.value)} multiline minRows={2} />
            <TextField label="توضیح کامل (صفحهٔ دوره)" value={description} onChange={(e) => setDescription(e.target.value)} multiline minRows={4} />
            <TextField label="آدرس تصویر جلد" value={cover} onChange={(e) => setCover(e.target.value)} dir="ltr" />
            <TextField label="آدرس ویدیوی معرفی/تریلر" value={trailer} onChange={(e) => setTrailer(e.target.value)} dir="ltr" />
            <TextField label="نام کاربری مدرس" value={instructor}
              onChange={(e) => setInstructor(e.target.value)} dir="ltr" />
            <CourseCertificateTemplate courseId={course.id} />
            <TextField label="متن قالب گواهی دوره" value={certificateTemplate}
              onChange={(e) => setCertificateTemplate(e.target.value)} multiline minRows={3}
              helperText={'متغیرها: ${holder}، ${title}، ${number}، ${date} | خالی = قالب پیش‌فرض'} />
            <TextField label="قیمت (ریال — ۰ = رایگان)" type="number" value={price} onChange={(e) => setPrice(e.target.value)} />
            <TextField label="ظرفیت (خالی = بی‌نهایت)" type="number" value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            <TextField select label="دسته موضوعی" value={topicId} onChange={(e) => setTopicId(e.target.value)}>
              <MenuItem value="">— بدون دسته —</MenuItem>
              {topics.map((t) => <MenuItem key={t.id} value={t.id}>{t.name}</MenuItem>)}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained">ذخیره</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- ثبت‌نام‌ها
function EnrollmentsDialog({ course, onClose, onSetStatus }: {
  course: Course;
  onClose: () => void;
  onSetStatus: (id: string, status: string) => void;
}) {
  const q = useQuery({ queryKey: ["enrollments", course.id], queryFn: () => fetchEnrollments(course.id) });
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>ثبت‌نام‌های دوره «{course.title}»</DialogTitle>
      <DialogContent>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>کاربر</TableCell><TableCell>وضعیت</TableCell><TableCell>سفارش</TableCell><TableCell>اقدام</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(q.data ?? []).map((e: Enrollment) => (
              <TableRow key={e.id}>
                <TableCell>{e.display_name ?? e.username ?? e.user_id.slice(0, 8)}</TableCell>
                <TableCell>{statusChip(e.status)}</TableCell>
                <TableCell>{e.order_number ?? "—"}</TableCell>
                <TableCell>
                  <Stack direction="row" spacing={0.5}>
                    {e.status === "pending" && (
                      <Button size="small" onClick={() => onSetStatus(e.id, "active")}>فعال‌سازی</Button>
                    )}
                    {e.status !== "completed" && (
                      <Button size="small" variant="outlined"
                        onClick={() => onSetStatus(e.id, "completed")}>
                        تکمیل (صدور گواهی)
                      </Button>
                    )}
                    {e.status !== "cancelled" && (
                      <Button size="small" color="error" onClick={() => onSetStatus(e.id, "cancelled")}>لغو</Button>
                    )}
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
            {!q.data?.length && <TableRow><TableCell colSpan={4}>ثبت‌نامی نیست</TableCell></TableRow>}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>بستن</Button></DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------- سؤال‌های آزمون
function ExamSettingsDialog({ exam, courses, onClose, onSave }: {
  exam: Exam; courses: Course[]; onClose: () => void; onSave: (payload: Record<string, unknown>) => void;
}) {
  const [title, setTitle] = useState(exam.title);
  const [courseId, setCourseId] = useState(exam.course_id ?? "");
  const [count, setCount] = useState(String(exam.questions_per_attempt ?? ""));
  const [minutes, setMinutes] = useState(String(exam.duration_minutes ?? ""));
  const [limit, setLimit] = useState(String(exam.max_attempts ?? ""));
  const [cooldown, setCooldown] = useState(String(exam.cooldown_minutes));
  const [passing, setPassing] = useState(String(exam.pass_percent));
  const [status, setStatus] = useState(exam.status);
  const optionalNumber = (value: string) => value === "" ? null : Number(value);
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <form onSubmit={(event) => {
        event.preventDefault();
        onSave({ title, course_id: courseId || null, questions_per_attempt: optionalNumber(count),
          duration_minutes: optionalNumber(minutes), max_attempts: optionalNumber(limit),
          cooldown_minutes: Number(cooldown), pass_percent: Number(passing), status });
      }}>
        <DialogTitle>تنظیمات آزمون</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField required label="عنوان" value={title} onChange={(event) => setTitle(event.target.value)} />
            <TextField select label="دوره مرتبط" value={courseId} onChange={(event) => setCourseId(event.target.value)}>
              <MenuItem value="">آزمون مستقل</MenuItem>
              {courses.map((course) => <MenuItem key={course.id} value={course.id}>{course.title}</MenuItem>)}
            </TextField>
            <TextField required select label="وضعیت" value={status} onChange={(event) => setStatus(event.target.value as Exam["status"])}>
              <MenuItem value="draft">پیش‌نویس</MenuItem><MenuItem value="published">منتشرشده</MenuItem>
            </TextField>
            <TextField label="تعداد سؤال تصادفی (خالی = همه سؤال‌ها)" type="number" value={count} onChange={(event) => setCount(event.target.value)} />
            <TextField label="مدت آزمون، دقیقه (خالی = بدون محدودیت)" type="number" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
            <TextField label="سقف تلاش (خالی = نامحدود)" type="number" value={limit} onChange={(event) => setLimit(event.target.value)} />
            <TextField label="فاصله انتظار، دقیقه" type="number" value={cooldown} onChange={(event) => setCooldown(event.target.value)} />
            <TextField label="حد قبولی، درصد" type="number" value={passing} onChange={(event) => setPassing(event.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={onClose}>انصراف</Button><Button type="submit" variant="contained">ذخیره</Button></DialogActions>
      </form>
    </Dialog>
  );
}

function QuestionsDialog({ exam, onClose, onAdd, onDelete }: {
  exam: Exam;
  onClose: () => void;
  onAdd: (payload: Record<string, unknown>) => void;
  onDelete: (qid: string) => void;
}) {
  const [editing, setEditing] = useState<ExamQuestion | null>(null);
  const [points, setPoints] = useState("1");
  const [explanation, setExplanation] = useState("");
  const [prompt, setPrompt] = useState("");
  const [opts, setOpts] = useState("گزینه ۱\nگزینه ۲");
  const [correct, setCorrect] = useState("0");
  const q = useQuery({ queryKey: ["exam-questions", exam.id], queryFn: () => fetchExamQuestions(exam.id) });
  const query = useQueryClient();
  const update = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) => updateExamQuestion(exam.id, id, payload),
    onSuccess: () => { reset(); void query.invalidateQueries({ queryKey: ["exam-questions", exam.id] }); },
  });
  function reset() {
    setEditing(null); setPrompt(""); setOpts("گزینه ۱\nگزینه ۲"); setCorrect("0");
    setPoints("1"); setExplanation("");
  }
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const options = opts.split("\n").map((s) => s.trim()).filter(Boolean);
    const payload = { prompt: prompt.trim(), points: Number(points), explanation: explanation.trim() || null };
    const fields = editing?.kind === "essay" ? payload : { ...payload, options, correct_index: Number(correct) };
    if (editing) update.mutate({ id: editing.id, payload: fields });
    else onAdd(fields);
  };
  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>سؤال‌های آزمون «{exam.title}» — پاسخ صحیح فقط سمت سرور</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <ExamWorkbookImport examId={exam.id} />
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>سؤال</TableCell><TableCell>گزینه‌ها</TableCell><TableCell>پاسخ صحیح</TableCell><TableCell> </TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(q.data ?? []).map((item: ExamQuestion) => (
                  <TableRow key={item.id}>
                    <TableCell>{item.prompt}{item.kind === "essay" ? " (تمرینی)" : ""}</TableCell>
                    <TableCell>{item.options.join(" / ")}</TableCell>
                    <TableCell>{item.correct_index !== undefined ? item.options[item.correct_index] : "—"}</TableCell>
                    <TableCell><Stack direction="row">
                      <Button size="small" onClick={() => {
                        setEditing(item); setPrompt(item.prompt); setOpts(item.options.join("\n"));
                        setCorrect(String(item.correct_index ?? 0)); setPoints(String(item.points)); setExplanation(item.explanation ?? "");
                      }}>ویرایش</Button>
                      <Button size="small" color="error" onClick={() => onDelete(item.id)}>حذف</Button>
                    </Stack></TableCell>
                  </TableRow>
                ))}
                {!q.data?.length && <TableRow><TableCell colSpan={4}>سؤالی نیست</TableCell></TableRow>}
              </TableBody>
            </Table>
            {update.error && <Alert severity="error">{errDetail(update.error)}</Alert>}
            {editing && <Button onClick={reset}>انصراف از ویرایش سؤال</Button>}
            <TextField required label="متن سؤال" value={prompt} onChange={(e) => setPrompt(e.target.value)} multiline minRows={2} />
            {editing?.kind !== "essay" && <>
            <TextField label="گزینه‌ها (هر خط یک گزینه، ۲ تا ۶)" value={opts} onChange={(e) => setOpts(e.target.value)} multiline minRows={3} />
            <TextField label="اندیس پاسخ صحیح (از صفر)" type="number" value={correct} onChange={(e) => setCorrect(e.target.value)} />
            </>}
            <TextField required label="امتیاز" type="number" value={points} onChange={(e) => setPoints(e.target.value)} />
            <TextField label="توضیح پاسخ" value={explanation} onChange={(e) => setExplanation(e.target.value)} multiline minRows={2} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>بستن</Button>
          <Button disabled={update.isPending} type="submit" variant="contained">{editing ? "ذخیره سؤال" : "افزودن سؤال"}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- صدور گواهی دستی
function IssueDialog({ open, courses, exams, onClose, onSubmit }: {
  open: boolean;
  courses: Course[];
  exams: Exam[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [userId, setUserId] = useState("");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"course" | "exam">("course");
  const [refId, setRefId] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const payload: Record<string, unknown> = { user_id: userId.trim(), title: title.trim() };
    if (kind === "course" && refId) payload.course_id = refId;
    if (kind === "exam" && refId) payload.exam_id = refId;
    onSubmit(payload);
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>صدور دستی گواهی (idempotent)</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField required label="شناسه کاربر (UUID)" value={userId} onChange={(e) => setUserId(e.target.value)} />
            <TextField required label="عنوان گواهی" value={title} onChange={(e) => setTitle(e.target.value)} />
            <TextField select label="نوع مرجع" value={kind} onChange={(e) => setKind(e.target.value as "course" | "exam")}>
              <MenuItem value="course">دوره</MenuItem>
              <MenuItem value="exam">آزمون</MenuItem>
            </TextField>
            <TextField select required label="مرجع" value={refId} onChange={(e) => setRefId(e.target.value)}>
              {(kind === "course" ? courses.map((c) => ({ id: c.id, label: c.title }))
                : exams.map((x) => ({ id: x.id, label: x.title }))
              ).map((o) => <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>)}
            </TextField>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained">صدور</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
