import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControl,
  FormControlLabel, FormLabel, Paper, Radio, RadioGroup, Stack, Typography,
} from "@mui/material";
import { useEffect, useState } from "react";
import {
  type AcademyAttempt, type AcademyExam, downloadCertificate, fetchCourseExams, startCourseExam, submitCourseExam,
} from "../academy";

export default function AcademyCourseExams({ courseId }: { courseId: string }) {
  const [exams, setExams] = useState<AcademyExam[]>([]);
  const [attempt, setAttempt] = useState<AcademyAttempt | null>(null);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [result, setResult] = useState<Awaited<ReturnType<typeof submitCourseExam>> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    let active = true;
    fetchCourseExams(courseId).then((data) => {
      if (active) setExams(data.items);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [courseId]);

  useEffect(() => {
    if (!attempt) return;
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
      setAttempt(await startCourseExam(examId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "شروع آزمون ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!attempt) return;
    setBusy(true);
    setError("");
    try {
      setResult(await submitCourseExam(attempt.attempt.id, attempt.questions.map((q) => answers[q.id])));
      setAttempt(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ثبت پاسخ‌ها ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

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
            <Typography>{exam.title} · {exam.duration_minutes.toLocaleString("fa-IR")} دقیقه</Typography>
            <Button variant="outlined" disabled={busy} onClick={() => void start(exam.id)}>شروع یا ادامه</Button>
          </Stack>
        ))}
      </Stack>
      <Dialog open={!!attempt} onClose={() => { if (!busy) setAttempt(null); }} fullWidth maxWidth="sm">
        <DialogTitle>{attempt?.exam.title}</DialogTitle>
        <DialogContent>
          <Stack spacing={2}>
            <Typography color={seconds ? "text.secondary" : "error"}>
              {seconds ? `زمان باقی‌مانده ${seconds.toLocaleString("fa-IR")} ثانیه` : "زمان آزمون پایان یافته است"}
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
            {attempt?.questions.map((question) => (
              <FormControl key={question.id} disabled={busy || !seconds}>
                <FormLabel>{question.prompt}</FormLabel>
                <RadioGroup value={answers[question.id] ?? ""} onChange={(event) => {
                  setAnswers((current) => ({ ...current, [question.id]: Number(event.target.value) }));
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
          <Button variant="contained" disabled={busy || !seconds || Object.keys(answers).length !== attempt?.questions.length}
            onClick={() => void submit()}>ثبت پاسخ‌ها</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
