// فاز ۱۲۰ - اجرای آزمون در سایت عمومی (صفحه‌بندی + نوار پیشرفت)
import { Alert, Box, Button, Chip, CircularProgress, Container, LinearProgress, Paper, Radio, Stack, Typography } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import AcademyAuthDialog from "../components/AcademyAuthDialog";
import { applySeo } from "../seo";
import { getToken } from "../academy";
import { fetchTestAccess, fetchTestPaper, submitAttempt, type Paper as TestPaper } from "../tests";

const fa = (n: number) => n.toLocaleString("fa-IR");
const PAGE_SIZE = 12;

export default function TestRunPage() {
  const { slug = "" } = useParams();
  const navigate = useNavigate();
  const [paper, setPaper] = useState<TestPaper | null>(null);
  const [access, setAccess] = useState<{ is_free: boolean; purchased: boolean; payable_amount: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needAuth, setNeedAuth] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "اجرای آزمون | رز دکتر", path: `/tests/run/${slug}`, noindex: true });
    if (!getToken()) { setNeedAuth(true); setAuthOpen(true); }
    fetchTestPaper(slug).then(setPaper).catch((e) => setError(e.message));
    fetchTestAccess(slug).then(setAccess).catch(() => { });
  }, [slug]);

  const qs = paper?.questions ?? [];
  const totalPages = Math.max(1, Math.ceil(qs.length / PAGE_SIZE));
  const slice = useMemo(() => qs.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE), [qs, page]);
  const answeredCount = Object.keys(answers).length;
  const allAnswered = qs.length > 0 && answeredCount === qs.length;

  const submit = async () => {
    setBusy(true);
    try {
      const ordered = qs.map((_, i) => answers[i] ?? 0);
      const r = await submitAttempt(slug, ordered);
      navigate(`/tests/result/${r.attempt.id}`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "ثبت پاسخ‌ها ناموفق بود";
      if (msg.includes("پرداخت") || msg.includes("پولی")) {
        setError("دسترسی این آزمون ثبت نشده است؛ لطفاً از صفحهٔ آزمون‌ها آن را خریداری کنید.");
      } else setError(msg);
    } finally { setBusy(false); }
  };

  if (needAuth && !getToken() && !authOpen) {
    return (
      <>
        <Header />
        <Container maxWidth="sm" sx={{ py: 8 }}>
          <Paper elevation={0} sx={{ p: 4, textAlign: "center", borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={800} sx={{ mb: 1 }}>ورود لازم است</Typography>
            <Typography color="text.secondary" sx={{ mb: 3 }}>برای اجرای آزمون و مشاهده کارنامه، با شماره موبایل وارد شوید.</Typography>
            <Button variant="contained" size="large" onClick={() => setAuthOpen(true)}>ورود / ثبت‌نام</Button>
          </Paper>
        </Container>
        <AcademyAuthDialog open={authOpen} onClose={() => setAuthOpen(false)} onDone={() => { setAuthOpen(false); setNeedAuth(false); }} />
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

  if (!paper) {
    return (
      <>
        <Header />
        <Box sx={{ display: "flex", justifyContent: "center", py: 10 }}><CircularProgress /></Box>
        <Footer />
      </>
    );
  }

  // آزمون پولی و خریداری‌نشده → صفحه خرید
  if (access && !access.is_free && !access.purchased) {
    return (
      <>
        <Header />
        <Container maxWidth="sm" sx={{ py: 8 }}>
          <Paper elevation={0} sx={{ p: 4, textAlign: "center", borderRadius: 3, border: "1px solid", borderColor: "divider" }}>
            <Typography fontWeight={800} sx={{ mb: 1 }}>این آزمون پولی است</Typography>
            <Typography color="text.secondary" sx={{ mb: 1 }}>
              مبلغ شرکت در این آزمون: {fa(access.payable_amount)} ریال — پس از پرداخت از طریق درگاه امن، بلافاصله می‌توانید آزمون را اجرا کنید.
            </Typography>
            <Button variant="contained" size="large" sx={{ mt: 2 }} href="/tests">
              بازگشت به فروشگاه آزمون‌ها
            </Button>
          </Paper>
        </Container>
        <Footer />
      </>
    );
  }

  return (
    <>
      <Header />
      <Container maxWidth="md" sx={{ py: { xs: 3, md: 4 } }}>
        <Typography variant="h5" fontWeight={800} sx={{ mb: 1 }}>{paper.test.effective_title ?? paper.test.title}</Typography>
        {paper.test.branding ? null : null}
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 2 }}>
          <Chip size="small" variant="outlined" label={`${fa(qs.length)} سؤال`} />
          <Chip size="small" variant="outlined" label={`پاسخ‌داده: ${fa(answeredCount)} از ${fa(qs.length)}`} />
        </Stack>
        <LinearProgress variant="determinate" value={Math.round((answeredCount / Math.max(1, qs.length)) * 100)} sx={{ mb: 3, borderRadius: 2, height: 8 }} />

        <Stack spacing={2}>
          {slice.map((q, si) => {
            const gi = page * PAGE_SIZE + si;
            return (
              <Paper key={q.id} elevation={0} sx={{ p: 2.5, borderRadius: 3, border: "1px solid", borderColor: answers[gi] !== undefined ? "primary.light" : "divider" }}>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Chip size="small" label={fa(gi + 1)} color={answers[gi] !== undefined ? "primary" : "default"} />
                  <Typography fontWeight={700} sx={{ pt: 0.5 }}>{q.prompt}</Typography>
                </Stack>
                {q.image_url && (
                  <Box component="img" src={q.image_url} alt={`تصویر سؤال ${fa(gi + 1)}`}
                    sx={{ maxWidth: "100%", height: "auto", borderRadius: 2, my: 1.5, display: "block", mx: "auto" }} />
                )}
                <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)" }, mt: 1.5 }}>
                  {q.options.map((label, oi) => (
                    <Paper key={oi} elevation={0} onClick={() => setAnswers((p) => ({ ...p, [gi]: oi }))}
                      sx={{
                        px: 2, py: 1.25, cursor: "pointer", borderRadius: 2, display: "flex", alignItems: "center", gap: 1,
                        border: "1px solid", borderColor: answers[gi] === oi ? "primary.main" : "divider",
                        bgcolor: answers[gi] === oi ? "primary.50" : "background.paper",
                        "&:hover": { bgcolor: "action.hover" },
                      }}>
                      <Radio checked={answers[gi] === oi} size="small" onChange={() => setAnswers((p) => ({ ...p, [gi]: oi }))} />
                      <Typography variant="body2">{label}</Typography>
                    </Paper>
                  ))}
                </Box>
              </Paper>
            );
          })}
        </Stack>

        <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 3 }} useFlexGap flexWrap="wrap">
          <Button disabled={page === 0} onClick={() => { setPage((p) => Math.max(0, p - 1)); window.scrollTo(0, 0); }}>
            ◀ بخش قبلی
          </Button>
          <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap" justifyContent="center">
            {Array.from({ length: totalPages }).map((_, p) => (
              <Chip key={p} size="small" label={fa(p + 1)} color={p === page ? "primary" : "default"}
                onClick={() => { setPage(p); window.scrollTo(0, 0); }} variant={p === page ? "filled" : "outlined"} />
            ))}
          </Stack>
          {page < totalPages - 1 ? (
            <Button variant="outlined" onClick={() => { setPage((p) => Math.min(totalPages - 1, p + 1)); window.scrollTo(0, 0); }}>
              بخش بعدی ▶
            </Button>
          ) : (
            <Button variant="contained" color="success" size="large" disabled={!allAnswered || busy} onClick={submit}>
              {busy ? "در حال محاسبه…" : allAnswered ? "صدور کارنامه و تفسیر" : `به ${fa(qs.length - answeredCount)} سؤال باقی‌مانده پاسخ دهید`}
            </Button>
          )}
        </Stack>
        {page < totalPages - 1 && (
          <Box sx={{ mt: 2, textAlign: "center" }}>
            <Button variant="contained" color="success" disabled={!allAnswered || busy} onClick={submit}>
              {busy ? "در حال محاسبه…" : "صدور کارنامه و تفسیر"}
            </Button>
          </Box>
        )}
      </Container>
      <AcademyAuthDialog open={authOpen} onClose={() => setAuthOpen(false)} onDone={() => { setAuthOpen(false); setNeedAuth(false); }} />
      <Footer />
    </>
  );
}
