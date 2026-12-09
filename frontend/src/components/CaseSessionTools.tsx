// ابزار جلسهٔ مشاوره (فاز ۱۱۴) — گرفتن آزمون توسط مشاور + ارسال نظرسنجی رضایت
// بازخورد میدانی: در هنگام مشاوره، مشاور بتواند آزمون را برای مراجع اختصاص دهد و
// پس از جلسه، نظرسنجی رضایت ارسال شود.
import { useState } from "react";
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControl, InputLabel, MenuItem, Paper, Select, Stack, Typography,
} from "@mui/material";
import PsychologyRoundedIcon from "@mui/icons-material/PsychologyRounded";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import { useMutation, useQuery } from "@tanstack/react-query";
import { errDetail } from "../api/client";
import { fetchPsychTests, type PsychTest } from "../api/psych";
import { assignPsychTest, sendSatisfactionSurvey } from "../api/siteops";

export default function CaseSessionTools({ caseId }: { caseId: string }) {
  const [testOpen, setTestOpen] = useState(false);
  const [testId, setTestId] = useState("");
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const testsQ = useQuery({
    queryKey: ["published-tests"],
    queryFn: fetchPsychTests,
    enabled: testOpen,
  });
  const published: PsychTest[] = (testsQ.data ?? []).filter((t) => t.status === "published");

  const assignMut = useMutation({
    mutationFn: () => assignPsychTest(caseId, testId),
    onSuccess: (res) => {
      setOkMsg(
        `آزمون «${res.test_title}» برای مراجع ارسال شد`
        + (res.notified
          ? " و اعلان دریافت کرد."
          : ` — مراجع حساب کاربری فعال ندارد؛ لینک اجرا: ${res.run_path} (از طریق گفتگو/SMS ارسال کنید)`),
      );
      setTestOpen(false);
      setTestId("");
    },
    onError: (e) => setError(errDetail(e)),
  });

  const surveyMut = useMutation({
    mutationFn: () => sendSatisfactionSurvey(caseId),
    onSuccess: (res) => {
      setOkMsg(
        res.notified
          ? `نظرسنجی «${res.template_title}» برای مراجع ارسال شد — پاسخ در بخش فرم‌های من ثبت می‌شود.`
          : `قالب نظرسنجی آماده شد؛ اما مراجع حساب کاربری فعال ندارد و اعلان ارسال نشد.`,
      );
    },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} gutterBottom>ابزار جلسه</Typography>
      {okMsg && <Alert severity="success" onClose={() => setOkMsg(null)} sx={{ mb: 1 }}>{okMsg}</Alert>}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 1 }}>{error}</Alert>}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
        <Button
          variant="outlined"
          startIcon={<PsychologyRoundedIcon />}
          onClick={() => { setOkMsg(null); setError(null); setTestOpen(true); }}
        >
          گرفتن آزمون توسط مشاور
        </Button>
        <Button
          variant="outlined"
          color="secondary"
          startIcon={<FactCheckOutlinedIcon />}
          disabled={surveyMut.isPending}
          onClick={() => { setOkMsg(null); setError(null); surveyMut.mutate(); }}
        >
          {surveyMut.isPending ? "در حال ارسال…" : "ارسال نظرسنجی رضایت"}
        </Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
        آزمون به مراجع اختصاص می‌یابد و اعلان اجرا برای او می‌رود؛ نظرسنجی پس از پایان جلسه ارسال شود.
      </Typography>

      <Dialog open={testOpen} onClose={() => setTestOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>ارسال آزمون به مراجع</DialogTitle>
        <DialogContent>
          {testsQ.isLoading && <CircularProgress size={24} sx={{ mt: 2 }} />}
          {testsQ.error && <Alert severity="error" sx={{ mt: 2 }}>{errDetail(testsQ.error)}</Alert>}
          <FormControl size="small" fullWidth sx={{ mt: 1 }}>
            <InputLabel>آزمون منتشرشده</InputLabel>
            <Select value={testId} label="آزمون منتشرشده" onChange={(e) => setTestId(e.target.value)}>
              {published.map((t) => (
                <MenuItem key={t.id} value={t.id}>{t.title}</MenuItem>
              ))}
              {published.length === 0 && !testsQ.isLoading && (
                <MenuItem disabled>آزمون منتشرشده‌ای یافت نشد</MenuItem>
              )}
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTestOpen(false)}>انصراف</Button>
          <Button
            variant="contained"
            disabled={!testId || assignMut.isPending}
            onClick={() => assignMut.mutate()}
          >
            {assignMut.isPending ? "در حال ارسال…" : "ارسال"}
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
