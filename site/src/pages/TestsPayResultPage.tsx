// فاز ۱۲۰ - نتیجهٔ بازگشت از درگاه پرداخت آزمون‌ها
// callback درگاه به /tests/pay/result?state=...&order=<uuid> برمی‌گردد
import { Alert, Button, Container, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { applySeo } from "../seo";
import { getToken } from "../academy";
import { fetchPurchaseStatus } from "../tests";

const fa = (n: number) => n.toLocaleString("fa-IR");

export default function TestsPayResultPage() {
  const [params] = useSearchParams();
  const state = params.get("state") ?? "";
  const orderId = params.get("order") ?? "";
  const [order, setOrder] = useState<{ status: string; payable_amount: number; test_slug: string | null; test_title: string | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
    applySeo({ title: "نتیجهٔ پرداخت | آزمون‌های رز دکتر", path: "/tests/pay/result", noindex: true });
    if (orderId && getToken()) {
      fetchPurchaseStatus(orderId).then(setOrder).catch(() => setError("دریافت وضعیت سفارش ناموفق بود؛ وارد همان حسابی شوید که خرید را انجام داده است."));
    } else if (!getToken()) {
      setError("برای مشاهدهٔ وضعیت خرید، با همان حساب وارد شوید که پرداخت را انجام داده است.");
    }
  }, [orderId]);

  const ok = state === "success" && order?.status === "paid";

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
              {order.test_title ? `آزمون «${order.test_title}» — ` : ""}
              مبلغ: {fa(order.payable_amount)} ریال — وضعیت: {order.status === "paid" ? "پرداخت‌شده" : order.status === "pending" ? "در انتظار پرداخت" : order.status}
            </Typography>
          )}
          {error && <Alert severity="warning" sx={{ mt: 2, textAlign: "right" }}>{error}</Alert>}
          {state !== "success" && (
            <Typography color="text.secondary" sx={{ mt: 1 }}>
              اگر مبلغ از حساب شما کسر شده اما سفارش پرداخت‌شده ثبت نشده، معمولاً تا ۷۲ ساعت به‌صورت خودکار به کارت شما بازمی‌گردد. در صورت نیاز با پشتیبانی تماس بگیرید.
            </Typography>
          )}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} sx={{ mt: 3, justifyContent: "center" }}>
            {ok && order?.test_slug && (
              <Button variant="contained" size="large" href={`/tests/run/${order.test_slug}`}>
                شروع آزمون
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
