// فاز ۸۶ - آکادمی رز دکتر: سبد خرید → پرداخت در درگاه (شبیه‌ساز/زرین‌پال)
// فاز ۱۲۰ — سبد مشترک: دوره‌ها + آزمون‌های روان‌شناسی؛ پرداخت هر بخش جداگانه
// انجام می‌شود (سفارش kind='course' برای دوره‌ها، kind='psych_test' برای آزمون‌ها).
import {
  Alert, Box, Button, Chip, Container, Divider, Paper, Stack, Typography,
} from "@mui/material";
import { useI18n } from "../i18n";
import { useCallback, useEffect, useState } from "react";
import { applySeo } from "../seo";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import AcademyAuthDialog from "../components/AcademyAuthDialog";
import {
  CART_EVENT, academyCheckout, academyPay, checkoutPsychTests, fetchAcademyCourses,
  getCart, getStoredUser, getToken, removeFromCart,
  type AcademyCourseSummary, type CartItem,
} from "../academy";

const fa = (n: number) => n.toLocaleString("fa-IR");

export default function AcademyCartPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [courses, setCourses] = useState<AcademyCourseSummary[] | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);
  const [busy, setBusy] = useState<"course" | "psych_test" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [okMsg, setOkMsg] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authFor, setAuthFor] = useState<"course" | "psych_test">("course");
  const [user, setUser] = useState(getStoredUser());

  const reload = useCallback(() => {
    setItems(getCart());
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    // فاز ۱۰۱ — سئو: سبد خرید خصوصی است؛ ایندکس نشود (applySeo عنوان را هم تنظیم می‌کند)
    applySeo({ title: t("سبد خرید | آکادمی رز دکتر"), path: "/academy/cart", noindex: true });
    reload();
    fetchAcademyCourses().then(setCourses).catch(() => setCourses([]));
    const onCart = () => reload();
    window.addEventListener(CART_EVENT, onCart);
    return () => window.removeEventListener(CART_EVENT, onCart);
  }, [reload]);

  const courseItems = items.filter((x) => x.kind === "course");
  const testItems = items.filter((x) => x.kind === "psych_test");
  const lines = (courses ?? []).filter((c) => courseItems.some((x) => x.id === c.id));
  const coursesTotal = lines.reduce((s, c) => s + c.price_amount, 0);
  const testsTotal = testItems.reduce((s, x) => s + (x.payable ?? 0), 0);
  const hasPaidCourses = lines.some((c) => !c.is_free);
  const hasPaidTests = testItems.length > 0;
  const buyNow = params.get("buy") === "1" || params.get("order") !== null;

  const doCourseCheckout = async (courseIds: string[]) => {
    setError(null);
    if (!courseIds.length) return;
    setBusy("course");
    try {
      const res = await academyCheckout(courseIds);
      if (res.order) {
        // یک سبد = یک سفارش = یک پرداخت
        const pay = await academyPay(res.order.id);
        window.location.href = pay.redirect_url;
        return;
      }
      // فقط دورهٔ رایگان بود — بلافاصله ثبت‌نام شد
      for (const id of courseIds) removeFromCart(id);
      setOkMsg("ثبت‌نام شما در دوره‌های رایگان انجام شد ✓");
      setTimeout(() => navigate("/academy/my"), 1200);
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در پرداخت");
      setBusy(null);
    }
  };

  const doTestsCheckout = async (testIds: string[]) => {
    setError(null);
    if (!testIds.length) return;
    if (!getToken()) { setAuthFor("psych_test"); setAuthOpen(true); return; }
    setBusy("psych_test");
    try {
      const res = await checkoutPsychTests(testIds);
      // آزمون‌های کنار گذاشته (رایگان/قبلاً خریداری‌شده) از سبد حذف می‌شوند
      for (const sk of res.skippable) removeFromCart(sk.id);
      if (res.order && res.redirect_url) {
        window.location.href = res.redirect_url;
        return;
      }
      setBusy(null);
      if (res.skippable.length) {
        setOkMsg(
          res.skippable.some((s) => s.reason === "owned")
            ? "آزمون‌های خریداری‌شده از سبد حذف شدند — از «کارنامه‌های من» قابل اجرا هستند ✓"
            : "آزمون‌های سبد رایگان‌اند و مستقیم قابل اجرا هستند ✓",
        );
      } else {
        setOkMsg("چیزی برای پرداخت در سبد آزمون‌ها نیست.");
      }
      reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا در پرداخت آزمون‌ها");
      setBusy(null);
    }
  };

  useEffect(() => {
    // ?buy=1 یا ?order=... → شروع خودکار checkout دوره‌ها پس از ورود (جریان قبلی آکادمی)
    if (buyNow && courseItems.length && getToken() && !busy && user) {
      void doCourseCheckout(courseItems.map((x) => x.id));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyNow, courseItems.length, user]);

  return (
    <Box>
      <Header />
      <Box sx={{ background: "linear-gradient(180deg,#fdf3f5 0%,#ffffff 100%)", pb: 6 }}>
        <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 }, minHeight: "55vh" }}>
          <Typography variant="h4" fontWeight={800} color="primary.main">{t("سبد خرید")}</Typography>
          <Typography variant="body2" color="text.secondary" mt={1}>
            دوره‌ها و آزمون‌های سبد اینجاست؛ پرداخت هر بخش جداگانه انجام می‌شود و پس از آن دسترسی فوری است.
          </Typography>

          {error && <Alert severity="error" sx={{ mt: 2 }} onClose={() => setError(null)}>{error}</Alert>}
          {okMsg && <Alert severity="success" sx={{ mt: 2 }}>{okMsg}</Alert>}

          {items.length === 0 && courses && (
            <Paper sx={{ p: 4, textAlign: "center", border: "1px solid #f3dce2", mt: 3 }}>
              <Typography color="text.secondary" mb={2}>{t("سبد خرید شما خالی است.")}</Typography>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} justifyContent="center">
                <Button component={RouterLink} to="/academy" variant="contained">{t("مشاهده دوره‌ها")}</Button>
                <Button component={RouterLink} to="/tests" variant="outlined">مشاهده آزمون‌ها</Button>
              </Stack>
            </Paper>
          )}

          {/* ---------- دوره‌های آکادمی ---------- */}
          {lines.length > 0 && (
            <>
              <Typography variant="subtitle1" fontWeight={800} mt={3} mb={1}>📚 دوره‌های آکادمی</Typography>
              <Stack spacing={1.5}>
                {lines.map((c) => (
                  <Paper key={c.id} sx={{ p: 2, border: "1px solid #f3dce2", borderRadius: 3 }}>
                    <Stack direction="row" alignItems="center" spacing={2}>
                      {c.cover_image_url && (
                        <Box component="img" src={c.cover_image_url} alt={c.title}
                          sx={{ width: 84, height: 60, objectFit: "cover", borderRadius: 2 }} />
                      )}
                      <Box flexGrow={1} sx={{ minWidth: 0 }}>
                        <Typography fontWeight={700} noWrap>{c.title}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {c.episodes_count > 0 ? `${fa(c.episodes_count)} جلسه` : "به‌زودی"}
                        </Typography>
                      </Box>
                      {c.is_free
                        ? <Chip size="small" color="success" label={t("رایگان")} />
                        : <Typography fontWeight={800} color="primary.main">{fa(c.price_amount)} ریال</Typography>}
                      <Button size="small" color="error" onClick={() => { removeFromCart(c.id); reload(); }}>
                        حذف
                      </Button>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
              <Paper sx={{ p: 3, mt: 2, border: "1px solid #f3dce2", borderRadius: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body1">{t("جمع دوره‌ها")}</Typography>
                  <Typography variant="h6" fontWeight={800} color="primary.main">
                    {hasPaidCourses ? `${fa(coursesTotal)} ریال` : "رایگان"}
                  </Typography>
                </Stack>
                <Divider sx={{ my: 2 }} />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <Button variant="contained" size="large" disabled={busy !== null}
                    onClick={() => void doCourseCheckout(courseItems.map((x) => x.id))} fullWidth>
                    {busy === "course" ? "در حال اتصال به درگاه..."
                      : hasPaidCourses ? "پرداخت و ثبت‌نام دوره‌ها" : "ثبت‌نام رایگان"}
                  </Button>
                  <Button component={RouterLink} to="/academy" variant="outlined" fullWidth>
                    ادامه خرید دوره
                  </Button>
                </Stack>
              </Paper>
            </>
          )}

          {/* ---------- آزمون‌های روان‌شناسی ---------- */}
          {testItems.length > 0 && (
            <>
              <Typography variant="subtitle1" fontWeight={800} mt={4} mb={1}>🧠 آزمون‌های روان‌شناسی</Typography>
              <Stack spacing={1.5}>
                {testItems.map((x) => (
                  <Paper key={x.id} sx={{ p: 2, border: "1px solid #e5d9f7", borderRadius: 3 }}>
                    <Stack direction="row" alignItems="center" spacing={2}>
                      <Box flexGrow={1} sx={{ minWidth: 0 }}>
                        <Typography fontWeight={700} noWrap>{x.title ?? "آزمون روان‌شناسی"}</Typography>
                        <Chip size="small" variant="outlined" label="آزمون" sx={{ mt: 0.5 }} />
                      </Box>
                      {(x.payable ?? 0) > 0
                        ? <Typography fontWeight={800} color="primary.main">{fa(x.payable ?? 0)} ریال</Typography>
                        : <Chip size="small" color="success" label="رایگان" />}
                      {x.slug && (
                        <Button size="small" component={RouterLink} to={`/tests/run/${x.slug}`}>
                          شروع
                        </Button>
                      )}
                      <Button size="small" color="error" onClick={() => { removeFromCart(x.id); reload(); }}>
                        حذف
                      </Button>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
              <Paper sx={{ p: 3, mt: 2, border: "1px solid #e5d9f7", borderRadius: 3 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="body1">جمع آزمون‌ها</Typography>
                  <Typography variant="h6" fontWeight={800} color="primary.main">
                    {hasPaidTests ? `${fa(testsTotal)} ریال` : "رایگان"}
                  </Typography>
                </Stack>
                <Divider sx={{ my: 2 }} />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
                  <Button variant="contained" size="large" color="secondary" disabled={busy !== null}
                    onClick={() => void doTestsCheckout(testItems.map((x) => x.id))} fullWidth>
                    {busy === "psych_test" ? "در حال اتصال به درگاه..." : "پرداخت آزمون‌ها و شروع"}
                  </Button>
                  <Button component={RouterLink} to="/tests" variant="outlined" fullWidth>
                    ادامه خرید آزمون
                  </Button>
                </Stack>
                {user && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                    خریدار: {user.display_name} ({user.mobile})
                  </Typography>
                )}
              </Paper>
            </>
          )}

        </Container>
      </Box>
      <AcademyAuthDialog
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onDone={() => {
          setUser(getStoredUser());
          if (authFor === "psych_test") void doTestsCheckout(testItems.map((x) => x.id));
          else void doCourseCheckout(courseItems.map((x) => x.id));
        }}
      />
      <Footer />
    </Box>
  );
}
