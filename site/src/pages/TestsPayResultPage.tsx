// فاز ۱۲۰ - نتیجهٔ بازگشت از درگاه پرداخت آزمون‌ها
// callback درگاه به /tests/pay/result?state=...&order=<uuid> برمی‌گردد
// فاز ۱۲۰ سبد — سفارش چندآزمونی: فهرست آزمون‌ها + حذف خودکار از سبد پس از موفقیت
import { Alert, Button, Container, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { applySeo } from "../seo";
import { getToken, removeTestItems } from "../academy";
import { fetchPurchaseStatus } from "../tests";

const fa = (n: number) => n.toLocaleString("fa-IR");

interface PayOrder {
  status: string;
  payable_amount: number;
  test_slug: string | null;
  test_title: string | null;
  tests: { id: string; slug: string; title: string }[];
}

export default function TestsPayResultPage() {
  const [params] = useSearchParams();
  const state = params.get("state") ?? "";
  const orderId = params.get("order") ?? "";
  const [order, setOrder] = useState<PayOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "نتیجهٔ پرداخت | آزمون‌های رز دکتر", path: "/tests/pay/result", noindex: true });
    if (orderId && getToken()) {
      fetchPurchaseStatus(orderId)
        .then((o) => {
          setOrder(o);
          // آزمون‌های پرداخت‌شده از سبد خرید حذف می‌شوند
          if (o.status === "paid" && o.tests?.length) removeTestItems(o.tests.map((t) => t.id));
        })
        .catch(() => setError("دریافت وضعیت سفارش ناموفق بود؛ وارد همان حسابی شوید که خرید را انجام داده است."));
    } else if (!getToken()) {
      setError("برای مشاهدهٔ وضعیت خرید، با همان حساب وارد شوید که پرداخت را انجام داده است.");
    }
  }, [orderId]);

  const ok = state === "success" && order?.status === "paid";
  const tests = order?.tests ?? [];

  return (
    <>
      <Header />
      <Container maxWidth="sm" sx={{ py: { xs: 4, md: 7 } }}>
        <Paper elevation={0} sx={{ p: { xs: 3, md: 4 }, borderRadius: 3, border: "1px solid", borderColor: "divider", textAlign: "center" }}>
          <Typography sx={{ fontSize: 52, mb: 1 }}>{ok ? "✅" : state === "success" ? "⏳" : "❌"}</Typography>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>
            {ok ? "پرداخت با موفقیت انجام شد" : (state === "success" ? "پرداخت در حال تأیید است" : "پرداخت ناموفق بود یا لغو شد")}
          </Typography>
          {order && (
            <Typography color="text.secondary" sx={{ mb: 1 }}>
              {tests.length === 1 && tests[0].title ? `آزمون «${tests[0].title}» — ` : ""}
              {tests.length > 1 ? `${fa(tests.length)} آزمون — ` : ""}
              مبلغ: {fa(order.payable_amount)} ریال — وضعیت: {order.status === "paid" ? "پرداخت‌شده" : order.status === "pending" ? "در انتظار پرداخت" : order.status}
            </Typography>
          )}
          {error && <Alert severity="warning" sx={{ mt: 2, textAlign: "right" }}>{error}</Alert>}
          {state !== "success" && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              اگر مبلغ از حساب شما کسر شده اما سفارش پرداخت‌شده ثبت نشده، معمولاً تا ۷۲ ساعت به‌صورت خودکار به کارت شما بازمی‌گردد. در صورت نیاز با پشتیبانی تماس بگیرید.
            </Typography>
          )}
          {ok && tests.length > 1 && (
            <Paper variant="outlined" sx={{ mt: 2, p: 1.5, textAlign: "right" }}>
              <Typography variant="caption" color="text.secondary" display="block" mb={0.5}>
                آزمون‌های فعال‌شده در این خرید:
              </Typography>
              {tests.map((t) => (
                <Typography key={t.id} variant="body2" fontWeight={700}>• {t.title}</Typography>
              ))}
            </Paper>
          )}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 3, justifyContent: "center" }}>
            {ok && tests.length === 1 && (
              <Button variant="contained" size="large" href={`/tests/run/${tests[0].slug}`}>
                شروع آزمون
              </Button>
            )}
            {ok && tests.length > 1 && (
              <Button variant="contained" size="large" href="/tests/results">
                کارنامه‌های من / شروع آزمون‌ها
              </Button>
            )}
            <Button variant="outlined" href="/tests">فروشگاه آزمون‌ها</Button>
          </Stack>
        </Paper>
      </Container>
      <Footer />
    </>
  );
}
