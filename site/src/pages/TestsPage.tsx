// فاز ۱۲۰ - فروشگاه آزمون‌های روان‌شناسی رز دکتر (سایت عمومی)
// فاز ۱۲۰ سبد — آزمون پولی: «افزودن به سبد خرید» (پرداخت گروهی) + «خرید مستقیم»
import { Box, Button, Chip, Container, Paper, Snackbar, Stack, Typography, CircularProgress, Alert } from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import AcademyAuthDialog from "../components/AcademyAuthDialog";
import { applySeo } from "../seo";
import { CART_EVENT, addTestToCart, cartCount, getStoredUser, getToken } from "../academy";
import { fetchPublicTests, purchaseTest, type PublicTest } from "../tests";

const fa = (n: number) => n.toLocaleString("fa-IR");

const CATS = [
  { id: "all", label: "همه آزمون‌ها" },
  { id: "clinical", label: "بالینی و سلامت روان" },
  { id: "personality", label: "شخصیت‌شناسی" },
  { id: "intelligence", label: "هوش، استعداد و شغل" },
  { id: "family", label: "ازدواج و خانواده" },
];

const CAT_OF: Record<string, string> = {
  "bdi-ii": "clinical", "bai": "clinical", "scl-90-r": "clinical", "mcmi-iii-175": "clinical", "mmpi-sf-370": "clinical",
  "glasser-bnq": "personality", "baron-eq-i-90": "personality", "cattell-16pf-187": "personality", "mbti-88": "personality",
  "raven-rspm-60": "intelligence", "holland-hcq-60": "intelligence", "gardner-mit-80": "intelligence",
  "enrich-47": "family", "mes-40": "family",
};

const CAT_COLOR: Record<string, string> = {
  clinical: "#ef4444", personality: "#8b5cf6", intelligence: "#06b6d4", family: "#10b981",
};

export default function TestsPage() {
  const navigate = useNavigate();
  const [tests, setTests] = useState<PublicTest[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cat, setCat] = useState("all");
  const [authOpen, setAuthOpen] = useState(false);
  const [pendingSlug, setPendingSlug] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [cart, setCart] = useState(cartCount());
  const [snack, setSnack] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "آزمون‌های روان‌شناسی | رز دکتر", path: "/tests" });
    fetchPublicTests().then(setTests).catch(() => setError("دریافت فهرست آزمون‌ها ناموفق بود؛ بعداً تلاش کنید."));
    const onCart = () => setCart(cartCount());
    window.addEventListener(CART_EVENT, onCart);
    return () => window.removeEventListener(CART_EVENT, onCart);
  }, []);

  const shown = useMemo(() => (tests ?? []).filter((t) => cat === "all" || CAT_OF[t.slug] === cat), [tests, cat]);

  const start = (t: PublicTest) => {
    if (t.is_free) { navigate(`/tests/run/${t.slug}`); return; }
    if (!getToken()) { setPendingSlug(t.slug); setAuthOpen(true); return; }
    buy(t);
  };

  const buy = async (t: PublicTest) => {
    setBusy(t.slug);
    try {
      const r = await purchaseTest(t.slug);
      window.location.href = r.redirect_url;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "آغاز پرداخت ناموفق بود";
      if (msg.includes("قبلاً خریداری")) navigate(`/tests/run/${t.slug}`);
      else setError(msg);
    } finally { setBusy(null); }
  };

  const priceChip = (t: PublicTest) => {
    if (t.is_free) return <Chip size="small" color="success" label="رایگان" />;
    if (t.discount_percent > 0) {
      return (
        <Stack direction="row" spacing={1} alignItems="center">
          <Chip size="small" color="error" label={`${fa(t.discount_percent)}٪ تخفیف`} />
          <Typography component="span" sx={{ textDecoration: "line-through", fontSize: 13, color: "text.secondary" }}>
            {fa(t.price_amount)}
          </Typography>
          <Chip size="small" color="primary" label={`${fa(t.payable_amount)} ریال`} />
        </Stack>
      );
    }
    return <Chip size="small" color="primary" label={`${fa(t.payable_amount)} ریال`} />;
  };

  return (
    <>
      <Header />
      <Container maxWidth="lg" sx={{ py: { xs: 3, md: 5 } }}>
        <Typography variant="h4" fontWeight={800} sx={{ mb: 1 }}>
          🧠 آزمون‌های استاندارد روان‌شناسی
        </Typography>
        <Typography color="text.secondary" sx={{ mb: 3 }}>
          ۱۴ ابزار استاندارد سنجش افسردگی، اضطراب، شخصیت، هوش و رابطه زناشویی — با کارنامه تحلیلی و تفسیر کامل. آزمون‌های پولی را می‌توانید به سبد خرید اضافه کنید و همه را با «یک» پرداخت فعال کنید؛ یا همان‌جا مستقیم بخرید.
        </Typography>

        {cart > 0 && (
          <Paper elevation={0} sx={{ mb: 2, px: 2.5, py: 1.5, borderRadius: 2, bgcolor: "secondary.main", color: "#fff",
            display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
            <Typography variant="body2" fontWeight={700}>
              🛒 {fa(cart)} مورد در سبد خرید شما
            </Typography>
            <Button size="small" component={RouterLink} to="/academy/cart" variant="contained"
              sx={{ bgcolor: "#fff", color: "secondary.main", fontWeight: 700 }}>
              مشاهده سبد و پرداخت
            </Button>
          </Paper>
        )}

        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 3 }}>
          {CATS.map((c) => (
            <Chip key={c.id} label={c.label} color={cat === c.id ? "primary" : "default"}
              onClick={() => setCat(c.id)} variant={cat === c.id ? "filled" : "outlined"} />
          ))}
        </Stack>

        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!tests && !error && (
          <Box sx={{ display: "flex", justifyContent: "center", py: 8 }}><CircularProgress /></Box>
        )}

        <Box sx={{
          display: "grid", gap: 2.5,
          gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", md: "repeat(3, 1fr)" },
        }}>
          {shown.map((t) => (
            <Paper key={t.id} elevation={0} sx={{
              p: 2.5, borderRadius: 3, height: "100%", display: "flex", flexDirection: "column", gap: 1.5,
              border: "1px solid", borderColor: "divider", borderTop: 4,
              borderTopColor: t.accent_color || CAT_COLOR[CAT_OF[t.slug]] || "#8b5cf6",
            }}>
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                <Typography fontWeight={800} sx={{ fontSize: 17 }}>{t.title}</Typography>
                {t.code && <Chip size="small" variant="outlined" label={t.code} sx={{ fontSize: 11 }} />}
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ flexGrow: 1, display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {(t.description ?? "").slice(0, 180)}
              </Typography>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                <Chip size="small" variant="outlined" label={`${fa(t.question_count)} سؤال`} />
                {t.estimated_minutes ? <Chip size="small" variant="outlined" label={`~${fa(t.estimated_minutes)} دقیقه`} /> : null}
                {priceChip(t)}
              </Stack>
              <Stack spacing={0.75}>
                {t.is_free ? (
                  <Button
                    fullWidth variant="contained" size="large"
                    onClick={() => start(t)}
                    sx={{ borderRadius: 2, fontWeight: 700 }}
                  >
                    شروع آزمون
                  </Button>
                ) : (
                  <>
                    <Button
                      fullWidth variant="contained" size="large" color="secondary"
                      onClick={() => { addTestToCart(t); setSnack(true); }}
                      sx={{ borderRadius: 2, fontWeight: 700 }}
                    >
                      🛒 افزودن به سبد خرید
                    </Button>
                    <Button
                      fullWidth size="small" disabled={busy === t.slug}
                      onClick={() => start(t)}
                      sx={{ borderRadius: 2 }}
                    >
                      {busy === t.slug ? "در حال اتصال به درگاه…" : "خرید مستقیم و شروع فوری"}
                    </Button>
                  </>
                )}
              </Stack>
            </Paper>
          ))}
        </Box>

        <Paper elevation={0} sx={{ mt: 4, p: 3, borderRadius: 3, bgcolor: "action.hover" }}>
          <Typography fontWeight={800} sx={{ mb: 1 }}>نتایج من</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            کارنامه آزمون‌هایی که داده‌اید (تحلیل و تفسیر کامل) همیشه در دسترس شماست.
          </Typography>
          {getStoredUser() ? (
            <Button component={RouterLink} to="/tests/results" variant="outlined">مشاهده کارنامه‌های من</Button>
          ) : (
            <Button variant="outlined" onClick={() => setAuthOpen(true)}>ورود / ثبت‌نام برای مشاهده نتایج</Button>
          )}
        </Paper>
      </Container>

      <Snackbar
        open={snack}
        autoHideDuration={6000}
        onClose={() => setSnack(false)}
        message="آزمون به سبد خرید اضافه شد ✓"
        action={
          <Button color="inherit" size="small" component={RouterLink} to="/academy/cart" onClick={() => setSnack(false)}>
            مشاهده سبد
          </Button>
        }
      />
      <AcademyAuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onDone={() => {
          setAuthOpen(false);
          if (pendingSlug) { const t = (tests ?? []).find((x) => x.slug === pendingSlug); setPendingSlug(null); if (t) buy(t); }
        }}
      />
      <Footer />
    </>
  );
}
