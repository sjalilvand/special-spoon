import { Box, Button, Chip, Container, Stack, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { useI18n } from "../i18n";

interface PillarItem {
  badge: string;
  title: string;
  desc: string;
  features: string[];
  ctaLabel: string;
  to: string;
  accentGradient: string;
  softBg: string;
  borderTint: string;
  icon: string;
}

export default function CommercialHub() {
  const { t } = useI18n();

  const pillars: PillarItem[] = [
    {
      badge: t("خدمات درمانی"),
      title: t("رزرو نوبت مشاوره و روان‌درمانی"),
      desc: t("انتخاب آنلاین متخصص، تعیین روز و ساعت جلسه فردی، زوج یا خانواده با پرداخت امن و پرونده محرمانه."),
      features: [
        t("مشاوره آنلاین و حضوری در سراسر کشور"),
        t("انتخاب زمان آزاد و پرداخت اینترنتی آنی"),
        t("پشتیبانی و پیگیری سریع نوبت‌ها"),
      ],
      ctaLabel: t("رزرو نوبت آنلاین"),
      to: "/booking",
      accentGradient: "linear-gradient(135deg, #8E1F3A 0%, #C8445B 100%)",
      softBg: "linear-gradient(160deg, #FFFFFF 0%, #FFF2F5 100%)",
      borderTint: "rgba(184, 59, 82, 0.28)",
      icon: "🩺",
    },
    {
      badge: t("فروشگاه و آکادمی"),
      title: t("محصولات و دوره‌های آموزشی"),
      desc: t("دسترسی به کارگاه‌ها، دوره‌های تخصصی خودشناسی، مهارت‌های زندگی و بسته‌های آموزشی با امکان خرید مستقیم."),
      features: [
        t("دوره‌های ویدئویی و محتوای کاربردی"),
        t("سبد خرید و تسویه آنلاین یکپارچه"),
        t("مناسب عموم و دانشجویان روان‌شناسی"),
      ],
      ctaLabel: t("مشاهده دوره‌ها و محصولات"),
      to: "/academy",
      accentGradient: "linear-gradient(135deg, #A83248 0%, #E07A5F 100%)",
      softBg: "linear-gradient(160deg, #FFFFFF 0%, #FFF6F0 100%)",
      borderTint: "rgba(224, 122, 95, 0.3)",
      icon: "🎓",
    },
    {
      badge: t("ارزیابی تخصصی"),
      title: t("تست‌ها و آزمون‌های روان‌شناسی"),
      desc: t("انجام آزمون‌های استاندارد سلامت روان، شخصیت، اضطراب، افسردگی و روابط با تحویل گزارش تحلیلی."),
      features: [
        t("آزمون‌های معتبر و استاندارد بالینی"),
        t("تحلیل ساختاریافته و قابل استناد"),
        t("امکان ارجاع به مشاور پس از آزمون"),
      ],
      ctaLabel: t("شروع آزمون‌ها و ارزیابی"),
      to: "/panel/psych-tests",
      accentGradient: "linear-gradient(135deg, #6B2D5C 0%, #B83B52 100%)",
      softBg: "linear-gradient(160deg, #FFFFFF 0%, #F9F2F8 100%)",
      borderTint: "rgba(155, 77, 118, 0.28)",
      icon: "🧠",
    },
  ];

  return (
    <Box
      component="section"
      aria-label={t("خدمات اصلی رز دکتر")}
      sx={{
        py: { xs: 4.5, md: 6.5 },
        background:
          "radial-gradient(circle at 12% 15%, rgba(223, 102, 116, 0.11) 0%, transparent 45%), radial-gradient(circle at 88% 85%, rgba(142, 31, 58, 0.08) 0%, transparent 45%), linear-gradient(180deg, #FFF9FA 0%, #FFFFFF 100%)",
        borderTop: "1px solid rgba(223, 102, 116, 0.16)",
        borderBottom: "1px solid rgba(223, 102, 116, 0.16)",
      }}
    >
      <Container maxWidth="lg">
        <Stack spacing={1} alignItems="center" textAlign="center" sx={{ mb: { xs: 3.5, md: 4.5 } }}>
          <Chip
            label={t("سامانه جامع سلامت روان و آموزش")}
            sx={{
              bgcolor: "#FDECEF",
              color: "#8E1F3A",
              fontWeight: 800,
              border: "1px solid rgba(223, 102, 116, 0.35)",
            }}
          />
          <Typography
            variant="h4"
            fontWeight={900}
            sx={{ color: "#251F2D", fontSize: { xs: "1.45rem", sm: "1.8rem", md: "2.05rem" } }}
          >
            {t("سه مسیر تخصصی رز دکتر در یک پلتفرم یکپارچه")}
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 680, lineHeight: 1.9 }}>
            {t("از رزرو نوبت مشاوره تا شرکت در دوره‌های آموزشی و انجام آزمون‌های روان‌شناسی، همه خدمات با استاندارد حرفه‌ای در اختیار شماست.")}
          </Typography>
        </Stack>

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "repeat(3, minmax(0, 1fr))" },
            gap: { xs: 2.5, md: 3 },
            alignItems: "stretch",
          }}
        >
          {pillars.map((p) => (
            <Box
              key={p.title}
              sx={{
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
                p: { xs: 2.5, md: 3 },
                borderRadius: "26px",
                background: p.softBg,
                border: `1.5px solid ${p.borderTint}`,
                boxShadow: "0 20px 44px -14px rgba(142, 31, 58, 0.16), inset 0 1px 0 rgba(255,255,255,0.95)",
                transition: "transform 0.28s ease, box-shadow 0.28s ease",
                "&:hover": {
                  transform: "translateY(-6px)",
                  boxShadow: "0 28px 54px -14px rgba(142, 31, 58, 0.25)",
                },
              }}
            >
              <Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 2 }}>
                  <Box
                    sx={{
                      width: 52,
                      height: 52,
                      borderRadius: "16px",
                      background: p.accentGradient,
                      color: "#FFFFFF",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: 26,
                      boxShadow: "0 10px 22px -6px rgba(142, 31, 58, 0.4)",
                    }}
                  >
                    {p.icon}
                  </Box>
                  <Chip
                    size="small"
                    label={p.badge}
                    sx={{
                      fontWeight: 800,
                      bgcolor: "rgba(255, 255, 255, 0.9)",
                      color: "#8E1F3A",
                      border: `1px solid ${p.borderTint}`,
                    }}
                  />
                </Stack>

                <Typography variant="h6" fontWeight={900} sx={{ color: "#251F2D", mb: 1, lineHeight: 1.4 }}>
                  {p.title}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2, lineHeight: 1.85 }}>
                  {p.desc}
                </Typography>

                <Stack spacing={0.85} sx={{ mb: 2.5 }}>
                  {p.features.map((feat) => (
                    <Stack key={feat} direction="row" spacing={1} alignItems="center">
                      <Box
                        component="span"
                        sx={{
                          width: 7,
                          height: 7,
                          borderRadius: "50%",
                          bgcolor: "#B83B52",
                          flexShrink: 0,
                        }}
                      />
                      <Typography variant="caption" sx={{ color: "#3A2E35", fontWeight: 700, fontSize: "0.78rem" }}>
                        {feat}
                      </Typography>
                    </Stack>
                  ))}
                </Stack>
              </Box>

              <Button
                component={RouterLink}
                to={p.to}
                variant="contained"
                fullWidth
                sx={{
                  borderRadius: "14px",
                  py: 1.15,
                  fontWeight: 800,
                  fontSize: "0.9rem",
                  background: p.accentGradient,
                  boxShadow: "0 10px 22px -6px rgba(142, 31, 58, 0.42)",
                }}
              >
                {p.ctaLabel}
              </Button>
            </Box>
          ))}
        </Box>
      </Container>
    </Box>
  );
}
