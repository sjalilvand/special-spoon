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
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errDetail } from "../api/client";
import { fetchPsychTests, type PsychTest } from "../api/psych";
import { fetchFormTemplates } from "../api/forms";
import { assignPsychTest, fetchCaseTaskAssignments, sendFormToApplicant, sendSatisfactionSurvey, type CaseTaskRow } from "../api/siteops";
import { formatJalaliDateTime } from "../utils/jalali";
import { useNavigate } from "react-router-dom";
import { Chip, List, ListItemButton, ListItemText } from "@mui/material";

export default function CaseSessionTools({ caseId }: { caseId: string }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [testOpen, setTestOpen] = useState(false);
  const [testId, setTestId] = useState("");
  // فاز ۱۱۵ — ارسال پرسشنامه به مراجع
  const [formOpen, setFormOpen] = useState(false);
  const [formId, setFormId] = useState("");
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const testsQ = useQuery({
    queryKey: ["published-tests"],
    queryFn: fetchPsychTests,
    enabled: testOpen,
  });
  const published: PsychTest[] = (testsQ.data ?? []).filter((t) => t.status === "published");

  // فاز ۱۱۵ — تخصیص‌های آزمون/پرسشنامهٔ این پرونده (چه چیزی باید پر شود؟)
  const tasksQ = useQuery({
    queryKey: ["case-tasks", caseId],
    queryFn: () => fetchCaseTaskAssignments(caseId),
  });
  const tasks: CaseTaskRow[] = tasksQ.data?.items ?? [];

  const formsQ = useQuery({
    queryKey: ["form-templates-list"],
    queryFn: fetchFormTemplates,
    enabled: formOpen,
  });

  const formMut = useMutation({
    mutationFn: () => sendFormToApplicant(caseId, formId),
    onSuccess: (res) => {
      setOkMsg(`پرسشنامه «${res.template_title}» برای مراجع ارسال شد` + (res.notified ? " و اعلان دریافت کرد." : "."));
      setFormOpen(false);
      setFormId("");
      qc.invalidateQueries({ queryKey: ["case-tasks", caseId] });
    },
    onError: (e) => setError(errDetail(e)),
  });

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
        {/* فاز ۱۱۵ — ارسال پرسشنامه به مراجع */}
        <Button
          variant="outlined"
          color="info"
          startIcon={<FactCheckOutlinedIcon />}
          onClick={() => { setOkMsg(null); setError(null); setFormOpen(true); }}
        >
          ارسال پرسشنامه به مراجع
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

      {/* فاز ۱۱۵ — آزمون‌ها/پرسشنامه‌های در انتظار مراجع (دید مشاور در جلسه) */}
      {tasks.length > 0 && (
        <List dense sx={{ mt: 1, py: 0 }}>
          {tasks.slice(0, 6).map((t) => (
            <ListItemButton key={t.id} sx={{ borderRadius: 1, py: 0.5 }}
              onClick={() => { if (t.path) navigate(t.path); }}>
              <Chip size="small" variant="outlined"
                color={t.status === "completed" ? "success" : "warning"}
                label={t.status === "completed" ? "تکمیل" : "در انتظار"} sx={{ ml: 1 }} />
              <ListItemText
                primary={
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="body2" fontWeight={600}>{t.title}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {t.kind === "psych_test" ? "آزمون" : "پرسشنامه"}
                    </Typography>
                  </Stack>
                }
                secondary={t.created_at ? `تخصیص: ${formatJalaliDateTime(t.created_at)}` : undefined}
              />
            </ListItemButton>
          ))}
        </List>
      )}

      {/* فاز ۱۱۵ — دیالوگ ارسال پرسشنامه */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>ارسال پرسشنامه به مراجع</DialogTitle>
        <DialogContent>
          {formsQ.isLoading && <CircularProgress size={24} sx={{ mt: 2 }} />}
          {formsQ.error && <Alert severity="error" sx={{ mt: 2 }}>{errDetail(formsQ.error)}</Alert>}
          <FormControl size="small" fullWidth sx={{ mt: 1 }}>
            <InputLabel>پرسشنامه</InputLabel>
            <Select value={formId} label="پرسشنامه" onChange={(e) => setFormId(e.target.value)}>
              {(formsQ.data ?? []).map((t) => (
                <MenuItem key={t.id} value={t.id}>{t.title}{t.is_active ? "" : " (غیرفعال)"}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            مراجع آن را در «کارتابل من ← پرسشنامه‌های من» تکمیل می‌کند و وضعیت همین‌جا به‌روز می‌شود.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFormOpen(false)}>انصراف</Button>
          <Button variant="contained" disabled={!formId || formMut.isPending} onClick={() => formMut.mutate()}>
            {formMut.isPending ? "در حال ارسال…" : "ارسال"}
          </Button>
        </DialogActions>
      </Dialog>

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
