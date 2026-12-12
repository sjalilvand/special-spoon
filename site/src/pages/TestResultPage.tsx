// فاز ۱۲۰ - کارنامه تحلیلی و تفسیر آزمون (سایت عمومی)
import { Alert, Box, Button, Chip, Container, LinearProgress, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { applySeo } from "../seo";
import { getToken } from "../academy";
import { fetchMyResults, type AttemptResult } from "../tests";
import { buildReport } from "../testsReport";


const BADGE_COLOR: Record<number, "success" | "warning" | "error" | "info" | "default"> = {
  0: "success", 1: "info", 2: "warning", 3: "error",
};

export default function TestResultPage() {
  const { attemptId = "" } = useParams();
  const [attempt, setAttempt] = useState<AttemptResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "کارنامه آزمون | رز دکتر", path: "/tests/result", noindex: true });
    fetchMyResults()
      .then((items) => {
        const a = items.find((x) => x.id === attemptId);
        if (a) setAttempt(a);
        else setError("کارنامه یافت نشد یا به حساب شما تعلق ندارد.");
      })
      .catch(() => setError("دریافت کارنامه ناموفق بود؛ وارد حساب خود شوید."));
  }, [attemptId]);

  if (!getToken()) {
    return (
      <>
        <Header />
        <Container maxWidth="sm" sx={{ py: 8 }}>
          <Paper elevation={0} sx={{ p: 4, textAlign: "center", borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={800} sx={{ mb: 1 }}>ورود لازم است</Typography>
            <Typography color="text.secondary">برای مشاهدهٔ کارنامه با شماره موبایل همان حسابی وارد شوید که آزمون را داده‌اید.</Typography>
            <Button variant="contained" sx={{ mt: 2 }} component={RouterLink} to="/tests">بازگشت به آزمون‌ها</Button>
          </Paper>
        </Container>
        <Footer />
      </>
    );
  }

  if (error) {
    return (
      <>
        <Header />
        <Container maxWidth="sm" sx={{ py: 8 }}><Alert severity="error">{error}</Alert></Container>
        <Footer />
      </>
    );
  }

  if (!attempt) {
    return (
      <>
        <Header />
        <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}><LinearProgress sx={{ width: 240 }} /></Box>
        <Footer />
      </>
    );
  }

  const rep = buildReport(attempt.test_slug ?? "", attempt);
  const rows = rep.rows;

  return (
    <>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 4 } }}>
        <Typography variant="h5" fontWeight={800} sx={{ mb: 2 }}>🧾 کارنامه تحلیلی آزمون</Typography>

        {rep.warning && <Alert severity="error" sx={{ mb: 2, fontWeight: 700 }}>{rep.warning}</Alert>}

        {/* مکعب نمره + نشان سطح */}
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, border: "1px solid", borderColor: "divider", mb: 2.5 }}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems={{ sm: "center" }} justifyContent="space-between">
            <Stack>
              <Typography variant="body2" color="text.secondary">{rep.cubeLabel}</Typography>
              <Typography sx={{ fontSize: 40, fontWeight: 900, lineHeight: 1.2 }}>{rep.cubeScore}</Typography>
              <Typography variant="body2" color="text.secondary">{rep.cubeSub}</Typography>
            </Stack>
            <Chip label={rep.badge} color={BADGE_COLOR[rep.badgeLevel] ?? "info"} sx={{ fontSize: 14, fontWeight: 800, py: 2 }} />
          </Stack>
        </Paper>

        <Typography fontWeight={800} sx={{ mb: 0.5 }}>{rep.headline}</Typography>
        <Typography color="text.secondary" sx={{ mb: 2.5 }}>{rep.overview}</Typography>

        {/* جدول مقیاس‌ها */}
        <Paper elevation={0} sx={{ borderRadius: 3, border: "1px solid", borderColor: "divider", overflow: "hidden", mb: 2.5 }}>
          <Box sx={{ overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
              <thead>
                <tr style={{ background: "#f1f5f9" }}>
                  <th style={{ padding: "10px 12px", textAlign: "right" }}>مقیاس / بُعد</th>
                  <th style={{ padding: "10px 12px", textAlign: "center" }}>نمره خام</th>
                  <th style={{ padding: "10px 12px", textAlign: "center" }}>شاخص استاندارد</th>
                  <th style={{ padding: "10px 12px", textAlign: "center" }}>وضعیت</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} style={{ borderTop: "1px solid #e2e8f0" }}>
                    <td style={{ padding: "9px 12px", fontWeight: 700 }}>{r.title}</td>
                    <td style={{ padding: "9px 12px", textAlign: "center" }}>{r.score}</td>
                    <td style={{ padding: "9px 12px", textAlign: "center", fontWeight: 700, color: "#1d4ed8" }}>{r.norm}</td>
                    <td style={{ padding: "9px 12px", textAlign: "center" }}>
                      <Chip size="small" variant="outlined" label={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Box>
        </Paper>

        {/* نوار درصد هر مقیاس */}
        <Stack spacing={1.25} sx={{ mb: 2.5 }}>
          {rows.map((r) => (
            <Box key={r.key}>
              <Stack direction="row" justifyContent="space-between" sx={{ mb: 0.25 }}>
                <Typography variant="body2" fontWeight={700}>{r.title}</Typography>
                <Typography variant="body2" color="text.secondary">{r.status}</Typography>
              </Stack>
              <LinearProgress variant="determinate" value={Math.min(100, Math.max(4, r.pct))} sx={{ height: 7, borderRadius: 2 }} />
              {r.desc && <Typography variant="caption" color="text.secondary">{r.desc}</Typography>}
            </Box>
          ))}
        </Stack>

        {/* تحلیل و تفسیر */}
        <Paper elevation={0} sx={{ p: 3, borderRadius: 3, bgcolor: "action.hover", mb: 2.5 }}>
          <Typography fontWeight={800} sx={{ mb: 1.5 }}>🔍 تحلیل و تفسیر</Typography>
          <Stack spacing={1.25}>
            {rep.paragraphs.map((p, i) => (
              <Typography key={i} variant="body2" sx={{ lineHeight: 2 }}>{p}</Typography>
            ))}
          </Stack>
          {rep.jobs && rep.jobs.length > 0 && (
            <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mt: 2 }}>
              {rep.jobs.map((j) => <Chip key={j} size="small" label={`💼 ${j}`} variant="outlined" />)}
            </Stack>
          )}
        </Paper>

        <Alert severity="info" sx={{ mb: 2 }}>
          این نتیجه ابزار غربالگری است و جایگزین ارزیابی بالینی مشاور نیست.
          {attempt.interpretation_guidance ? ` ${attempt.interpretation_guidance}` : ""}
        </Alert>

        <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap">
          <Button component={RouterLink} to="/tests" variant="contained">آزمون‌های دیگر</Button>
          <Button component={RouterLink} to="/tests/results" variant="outlined">کارنامه‌های من</Button>
          <Button component={RouterLink} to="/booking" variant="outlined">مشاوره با متخصص</Button>
        </Stack>
      </Container>
      <Footer />
    </>
  );
}
