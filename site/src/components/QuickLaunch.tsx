import { Box, Container, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { useI18n } from "../i18n";

// ---------------------------------------------------------------------------
// فاز ۱۲۳ — نوار «دسترسی سریع» موبایل در بالای صفحهٔ اصلی
// کاربر موبایل نباید برای رسیدن به سه خدمت اصلی، لندینگ بلند را اسکرول کند:
// پنج اکشن کلیدی مثل آیکون‌های اپ، یک‌ضربه در دسترس است (فقط زیر md).
// ---------------------------------------------------------------------------

interface QuickAction {
  label: string;
  hint: string;
  to: string;
  icon: string;
  grad: string;
}

const ACTIONS: QuickAction[] = [
  {
    label: "رزرو نوبت",
    hint: "مشاور حضوری و آنلاین",
    to: "/booking",
    icon: "🩺",
    grad: "linear-gradient(135deg,#8E1F3A 0%,#C8445B 100%)",
  },
  {
    label: "دوره‌های آموزشی",
    hint: "آکادمی رز دکتر",
    to: "/academy",
    icon: "🎓",
    grad: "linear-gradient(135deg,#A83248 0%,#E07A5F 100%)",
  },
  {
    label: "آزمون‌ها",
    hint: "۱۴ آزمون استاندارد",
    to: "/tests",
    icon: "🧠",
    grad: "linear-gradient(135deg,#6B2D5C 0%,#B83B52 100%)",
  },
  {
    label: "کلینیک‌ها",
    hint: "نزدیک‌ترین شعبه",
    to: "/clinics",
    icon: "🏥",
    grad: "linear-gradient(135deg,#3D6B57 0%,#5F9B7E 100%)",
  },
  {
    label: "مشاوره تلفنی",
    hint: "بدون انتظار",
    to: "/services/psychotherapy",
    icon: "📞",
    grad: "linear-gradient(135deg,#7C4A6D 0%,#B36A9D 100%)",
  },
];

export default function QuickLaunch() {
  const { t } = useI18n();
  return (
    <Container
      maxWidth="lg"
      sx={{ display: { xs: "block", md: "none" }, mt: "-34px", position: "relative", zIndex: 5 }}
    >
      <Box
        aria-label={t("دسترسی سریع به خدمات رز دکتر")}
        sx={{
          display: "flex",
          gap: 1.2,
          overflowX: "auto",
          scrollSnapType: "x proximity",
          pb: 1,
          px: 0.5,
          "&::-webkit-scrollbar": { display: "none" },
          scrollbarWidth: "none",
        }}
      >
        {ACTIONS.map((a) => (
          <Stack
            key={a.to}
            component={RouterLink}
            to={a.to}
            sx={{
              flex: "0 0 auto",
              width: 118,
              scrollSnapAlign: "start",
              alignItems: "center",
              textAlign: "center",
              textDecoration: "none",
              bgcolor: "#fff",
              border: "1px solid #f3dce2",
              borderRadius: "18px",
              py: 1.4,
              px: 1,
              boxShadow: "0 10px 24px -10px rgba(142,31,58,0.16)",
              "&:active": { transform: "scale(.97)" },
              transition: "transform .15s ease",
            }}
          >
            <Box
              aria-hidden
              sx={{
                width: 46,
                height: 46,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 22,
                mb: 0.7,
                background: a.grad,
                boxShadow: "0 6px 14px -6px rgba(142,31,58,0.45)",
              }}
            >
              {a.icon}
            </Box>
            <Typography sx={{ fontSize: 12.5, fontWeight: 800, color: "text.primary", lineHeight: 1.5 }}>
              {t(a.label)}
            </Typography>
            <Typography sx={{ fontSize: 10.5, color: "text.secondary", lineHeight: 1.6 }}>
              {t(a.hint)}
            </Typography>
          </Stack>
        ))}
      </Box>
    </Container>
  );
}
