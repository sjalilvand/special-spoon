// فاز ۱۲۰ - کارنامه‌های من (سایت عمومی)
import { Alert, Box, Button, Chip, CircularProgress, Container, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import AcademyAuthDialog from "../components/AcademyAuthDialog";
import { applySeo } from "../seo";
import { getToken } from "../academy";
import { fetchMyResults, fa, type AttemptResult } from "../tests";

export default function TestsResultsPage() {
  const [items, setItems] = useState<AttemptResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "کارنامه‌های من | رز دکتر", path: "/tests/results", noindex: true });
    if (!getToken()) { setAuthOpen(true); return; }
    fetchMyResults().then(setItems).catch(() => setError("دریافت نتایج ناموفق بود."));
  }, []);

  return (
    <>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 4 } }}>
        <Typography variant="h5" fontWeight={800} sx={{ mb: 2 }}>📋 کارنامه‌های من</Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!items && !error && <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}><CircularProgress /></Box>}
        {items && items.length === 0 && (
          <Paper elevation={0} sx={{ p: 4, textAlign: "center", borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
            <Typography color="text.secondary" sx={{ mb: 2 }}>هنوز آزمونی نداده‌اید.</Typography>
            <Button variant="contained" component={RouterLink} to="/tests">شروع یک آزمون</Button>
          </Paper>
        )}
        <Stack spacing={1.5}>
          {(items ?? []).map((a) => (
            <Paper key={a.id} elevation={0} sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" useFlexGap flexWrap="wrap">
                <Box>
                  <Typography fontWeight={800}>{a.test_title ?? a.test_slug ?? "آزمون"}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    نمره: {fa(a.score)} — {a.interpretation_label}
                    {a.created_at ? ` — ${new Date(a.created_at).toLocaleDateString("fa-IR")}` : ""}
                  </Typography>
                </Box>
                <Button component={RouterLink} to={`/tests/result/${a.id}`} variant="outlined" size="small">
                  مشاهده کارنامه
                </Button>
              </Stack>
            </Paper>
          ))}
        </Stack>
        <Chip component={RouterLink} to="/tests" label="← فروشگاه آزمون‌ها" clickable sx={{ mt: 3 }} />
      </Container>
      <AcademyAuthDialog open={authOpen} onClose={() => setAuthOpen(false)} onDone={() => { setAuthOpen(false); fetchMyResults().then(setItems).catch(() => { }); }} />
      <Footer />
    </>
  );
}
