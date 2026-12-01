import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl,
  FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import { useEffect, useRef, useState } from "react";
import {
  type AcademyAttempt, type AcademyExam, downloadCertificate, fetchCourseExams, saveCourseExamAnswers, startCourseExam, submitCourseExam,
} from "../academy";

export default function AcademyCourseExams({ courseId }: { courseId: string }) {
  const [exams, setExams] = useState<AcademyExam[]>([]);
  const [attempt, setAttempt] = useState<AcademyAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Awaited<ReturnType<typeof submitCourseExam>> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState<number | null>(null);
  const pendingSave = useRef<Promise<void>>(Promise.resolve());
  const expirySubmitted = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCourseExams(courseId).then((data) => {
      if (active) setExams(data.items);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [courseId]);

  useEffect(() => {
    if (!attempt || attempt.exam.duration_minutes === null) return;
    const deadline = Date.parse(attempt.attempt.started_at) + attempt.exam.duration_minutes * 60_000;
    const tick = () => setSeconds(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [attempt]);

  async function start(examId: string) {
    setBusy(true);
    setError("");
    setResult(null);
    setAnswers({});
    try {
      const delivery = await startCourseExam(examId);
      if ("result" in delivery) {
        setResult(delivery.result);
      } else {
        const restored: Record<string, number> = {};
        delivery.answers.forEach((answer, index) => {
          if (answer !== null && delivery.questions[index]) restored[delivery.questions[index].id] = answer;
        });
        setAnswers(restored);
        setSeconds(null);
        setAttempt(delivery);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "شروع آزمون ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function submit(finalizeSaved = false) {
    if (!attempt) return;
    setBusy(true);
    setError("");
    try {
      await pendingSave.current;
      setResult(await submitCourseExam(attempt.attempt.id, attempt.questions.map((q) => answers[q.id] ?? null), finalizeSaved));
      setAttempt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ‌ها ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!attempt || seconds !== 0 || busy || expirySubmitted.current === attempt.attempt.id) return;
    expirySubmitted.current = attempt.attempt.id;
    void submit(true);
  });

  if (!exams.length && !error) return null;
  const certificate = result?.certificate;
  return (
    <Paper variant="outlined" sx={{ mt: 3, p: 3, borderRadius: 4 }}>
      <Stack spacing={2}>
        <Typography variant="h6" color="primary.main">آزمون‌های دوره</Typography>
        {!attempt && error && <Alert severity="error">{error}</Alert>}
        {result && (
          <Alert severity={result.passed ? "success" : "warning"}>
            نتیجه آزمون {result.passed ? "قبول" : "مردود"} · نمره {result.score_percent.toLocaleString("fa-IR")}٪
            {certificate && <Button onClick={() => void downloadCertificate(certificate)
              .catch((err: Error) => setError(err.message))}>دریافت گواهی</Button>}
          </Alert>
        )}
        {exams.map((exam) => (
          <Stack key={exam.id} direction="row" spacing={2} justifyContent="space-between" alignItems="center">
            <Typography>{exam.title} · {exam.duration_minutes === null ? "بدون محدودیت زمانی" : `${exam.duration_minutes.toLocaleString("fa-IR")} دقیقه`}</Typography>
            <Button variant="outlined" disabled={busy} onClick={() => void start(exam.id)}>شروع یا ادامه</Button>
          </Stack>
        ))}
      </Stack>
      <Dialog open={!!attempt} onClose={() => { if (!busy) setAttempt(null); }} fullWidth maxWidth="sm">
        <DialogTitle>{attempt?.exam.title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            {attempt?.exam.duration_minutes !== null && <Typography color={seconds ? "text.secondary" : "error"}>
              {seconds === null ? "در حال دریافت زمان آزمون…" : seconds > 0 ? `زمان باقی‌مانده ${seconds.toLocaleString("fa-IR")} ثانیه` : "زمان آزمون پایان یافته است"}
            </Typography>}
            {error && <Alert severity="error">{error}</Alert>}
            {attempt?.practice.length ? <Typography variant="subtitle2">سؤال‌های تشریحی تمرینی، بدون امتیاز</Typography> : null}
            {attempt?.practice.map((question) => <TextField key={question.id} label={question.prompt}
              placeholder="یادداشت تمرینی برای خودتان" multiline minRows={2} />)}
            {attempt?.questions.map((question) => (
              <FormControl key={question.id} disabled={busy || seconds === 0}>
                <FormLabel>{question.prompt}</FormLabel>
                <RadioGroup value={answers[question.id] ?? ""} onChange={(event) => {
                  const updated = { ...answers, [question.id]: Number(event.target.value) };
                  setAnswers(updated);
                  const submitted = attempt.questions.map((item) => updated[item.id] ?? null);
                  pendingSave.current = pendingSave.current
                    .then(() => saveCourseExamAnswers(attempt.attempt.id, submitted))
                    .catch((err: Error) => setError(err.message));
                }}>
                  {question.options.map((option, index) => (
                    <FormControlLabel key={index} value={index} control={<Radio />} label={option} />
                  ))}
                </RadioGroup>
              </FormControl>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button disabled={busy} onClick={() => setAttempt(null)}>بستن</Button>
          <Button variant="contained" disabled={busy || seconds === 0}
            onClick={() => void submit()}>ثبت پاسخ‌ها</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
