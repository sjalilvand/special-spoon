import { Button, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { useI18n } from "../i18n";
import { CART_EVENT, cartCount, getCart } from "../academy";

// ---------------------------------------------------------------------------
// فاز ۱۲۳ — نوار شناور سبد خرید موبایل
// روی /academy و /tests وقتی سبد خالی نیست، بالای تب‌بار ثابت می‌ماند تا
// «ادامه و پرداخت» همیشه یک ضربه فاصله داشته باشد (فقط زیر md).
// ---------------------------------------------------------------------------

const CART_ROUTES = ["/academy", "/tests"];

function fa(n: number): string {
  return n.toLocaleString("fa-IR");
}

export default function MobileCartBar() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const [count, setCount] = useState(cartCount());
  const [total, setTotal] = useState(0);
  const [totalKnown, setTotalKnown] = useState(false);

  const refresh = () => {
    const items = getCart();
    setCount(items.length);
    // قیمت فقط برای آزمون‌ها snapshot شده؛ اگر همهٔ آیتم‌ها قیمت داشتند جمع را نشان بده
    const withPrice = items.filter((x) => typeof x.payable === "number");
    if (withPrice.length === items.length && items.length > 0) {
      setTotal(withPrice.reduce((s, x) => s + (x.payable ?? 0), 0));
      setTotalKnown(true);
    } else {
      setTotal(0);
      setTotalKnown(false);
    }
  };

  useEffect(() => {
    refresh();
    window.addEventListener(CART_EVENT, refresh);
    return () => window.removeEventListener(CART_EVENT, refresh);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onCartRoute = CART_ROUTES.some((r) => pathname.startsWith(r)) && pathname !== "/academy/cart";
  const visible = count > 0 && onCartRoute;

  // فاز ۱۲۳ - حباب چت روی نوار سبد ننشیند: وقتی نوار دیده می‌شود، چت بالا می‌رود
  useEffect(() => {
    document.body.classList.toggle("has-cart-bar", visible);
    return () => document.body.classList.remove("has-cart-bar");
  }, [visible]);

  if (!visible) return null;

  return (
    <Paper
      elevation={0}
      sx={{
        position: "fixed",
        left: 10,
        right: 10,
        bottom: "calc(96px + env(safe-area-inset-bottom))",
        zIndex: 1250,
        display: { xs: "flex", md: "none" },
        alignItems: "center",
        justifyContent: "space-between",
        gap: 1.5,
        borderRadius: "16px",
        bgcolor: "secondary.main",
        color: "#fff",
        px: 2,
        py: 1.2,
        boxShadow: "0 14px 30px -8px rgba(142,31,58,0.45)",
      }}
    >
      <Stack spacing={0.2}>
        <Typography sx={{ fontSize: 13, fontWeight: 800 }}>
          🛒 {fa(count)} {t("مورد در سبد خرید")}
        </Typography>
        {totalKnown && (
          <Typography sx={{ fontSize: 11.5, opacity: 0.9 }}>
            {t("جمع")}: {fa(total)} {t("ریال")}
          </Typography>
        )}
      </Stack>
      <Button
        component={RouterLink}
        to="/academy/cart"
        size="small"
        sx={{
          bgcolor: "#fff",
          color: "secondary.main",
          fontWeight: 800,
          borderRadius: 99,
          px: 2.2,
          whiteSpace: "nowrap",
          "&:hover": { bgcolor: "#f6e7ec" },
        }}
      >
        {t("ادامه و پرداخت")}
      </Button>
    </Paper>
  );
}
