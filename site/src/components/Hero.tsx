import { useEffect, useState } from "react";
import { Box, Button, Chip, Container, IconButton, Stack, Typography } from "@mui/material";
import { texts } from "../content/texts";

interface SlideItem {
  id: string;
  badge: string;
  title: string;
  highlight: string;
  desc: string;
  primaryText: string;
  primaryHref: string;
  secondaryText: string;
  secondaryHref: string;
  accentGradient: string;
  cardTitle: string;
  cardSubtitle: string;
  cardImage: string;
  metrics: { label: string; value: string }[];
  floatingTag: string;
}

const SLIDES: SlideItem[] = [
  {
    id: "safe-talk",
    badge: "کلینیک تخصصی سلامت روان رز دکتر — حضوری و آنلاین",
    title: "آرامش، از یک",
    highlight: "گفت‌وگوی امن و تخصصی آغاز می‌شود",
    desc: "در کلینیک رز دکتر، فضایی محرمانه و بدون قضاوت فراهم شده تا با همراهی روان‌شناسان و روان‌پزشکان دارای پروانه تخصصی، مسیر بهبود و رشد فردی را با اطمینان طی کنید.",
    primaryText: "رزرو نوبت آنلاین",
    primaryHref: "/booking",
    secondaryText: "آشنایی با خدمات",
    secondaryHref: "#services",
    accentGradient: "linear-gradient(135deg, #8E1F3A 0%, #C8445B 55%, #DF6674 100%)",
    cardTitle: "نوبت‌دهی هوشمند ۲۴ ساعته",
    cardSubtitle: "انتخاب مشاور بر اساس تخصص، زمان آزاد و نوع جلسه",
    cardImage: "/assets/img-13.png",
    metrics: [
      { label: "جلسه موفق", value: "+۵,۰۰۰" },
      { label: "متخصص دارای مجوز", value: "+۲۰" },
      { label: "رضایت مراجعان", value: "۹۸٪" },
    ],
    floatingTag: "پرونده کاملاً محرمانه و رمزنگاری‌شده",
  },
  {
    id: "family-couple",
    badge: "مشاوره تخصصی خانواده، ازدواج و زوج‌درمانی",
    title: "ساختن رابطه‌ای",
    highlight: "پایدار، همدلانه و سرشار از درک متقابل",
    desc: "از مشاوره پیش از ازدواج و شناخت الگوهای شخصیتی تا حل تعارضات زناشویی و فرزندپروری علمی، در کنار شما هستیم تا پیوندهای خانوادگی خود را مستحکم‌تر کنید.",
    primaryText: "انتخاب مشاور خانواده",
    primaryHref: "/booking",
    secondaryText: "مشاهده لیست متخصصان",
    secondaryHref: "#counselors",
    accentGradient: "linear-gradient(135deg, #9F2B48 0%, #D96B78 55%, #E89674 100%)",
    cardTitle: "جلسات حضوری و ویدیویی امن",
    cardSubtitle: "ارتباط مستقیم از سراسر ایران و خارج از کشور",
    cardImage: "/assets/img-13.png",
    metrics: [
      { label: "مشاوره پیش از ازدواج", value: "تخصصی" },
      { label: "پشتیبانی پیگیری", value: "۷ روز هفته" },
      { label: "شعب فعال", value: "سراسر کشور" },
    ],
    floatingTag: "امکان رزرو جلسه آنلاین بدون نیاز به مراجعه حضوری",
  },
  {
    id: "psych-tests",
    badge: "مرکز سنجش و آزمون‌های استاندارد روان‌شناسی",
    title: "شناخت عمیق‌تر خود با",
    highlight: "آزمون‌های معتبر بالینی و شخصیت‌شناسی",
    desc: "ارزیابی دقیق ویژگی‌های شخصیتی، سلامت روان، هوش هیجانی و استعداد تحصیلی-شغلی با تفسیر تخصصی و ارائه گزارش جامع تحلیلی توسط مشاوران رز دکتر.",
    primaryText: "شروع نوبت و ارزیابی",
    primaryHref: "/booking",
    secondaryText: "مسیر دریافت نوبت",
    secondaryHref: "#steps",
    accentGradient: "linear-gradient(135deg, #6E2346 0%, #B83B52 55%, #8A6FA0 100%)",
    cardTitle: "پروفایل روان‌شناختی جامع",
    cardSubtitle: "تفسیر علمی نتایج توسط متخصص بالینی",
    cardImage: "/assets/img-13.png",
    metrics: [
      { label: "آزمون استاندارد", value: "+۴۰" },
      { label: "گزارش تحلیلی", value: "فوری" },
      { label: "دقت سنجش", value: "بالینی" },
    ],
    floatingTag: "تحلیل تخصصی نتایج در جلسه مشاوره",
  },
  {
    id: "academy",
    badge: "آکادمی آموزشی و کارگاه‌های مهارتی رز دکتر",
    title: "یادگیری مهارت‌های زندگی با",
    highlight: "دوره‌های کاربردی اساتید برتر روان‌شناسی",
    desc: "دسترسی به کارگاه‌های تخصصی مدیریت استرس، هوش هیجانی، مهارت‌های ارتباطی و دوره‌های حرفه‌ای ویژه دانشجویان و علاقه‌مندان حوزه سلامت روان.",
    primaryText: "ورود به آکادمی رز دکتر",
    primaryHref: "/academy",
    secondaryText: "مشاهده دوره‌ها",
    secondaryHref: "#academy",
    accentGradient: "linear-gradient(135deg, #8E1F3A 0%, #B83B52 50%, #5B8C7E 100%)",
    cardTitle: "آکادمی تخصصی رز دکتر",
    cardSubtitle: "آموزش ویدیویی با گواهینامه معتبر پایان‌دوره",
    cardImage: "/assets/img-13.png",
    metrics: [
      { label: "کارگاه تخصصی", value: "+۳۰" },
      { label: "گواهینامه معتبر", value: "رسمی" },
      { label: "دسترسی آنلاین", value: "نامحدود" },
    ],
    floatingTag: "آموزش گام‌به‌گام با اساتید برجسته",
  },
];

const TAB_EMOJIS = ["🧠", "💞", "📋", "🎓"];

export default function Hero() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % SLIDES.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [paused]);

  const slide = SLIDES[activeIdx];

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: Number((-y * 10).toFixed(2)), ry: Number((x * 12).toFixed(2)) });
  };

  const handleMouseLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  return (
    <Box
      className="rose-hero-stage"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      sx={{ pt: { xs: 4, md: 7 }, pb: { xs: 6, md: 9 } }}
    >
      <Box
        aria-hidden
        sx={{
          position: "absolute", width: 480, height: 480, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(223,102,116,0.22) 0%, transparent 70%)",
          top: -160, right: -120, pointerEvents: "none",
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute", width: 420, height: 420, borderRadius: "50%",
          background: "radial-gradient(circle, rgba(246,195,172,0.34) 0%, transparent 70%)",
          bottom: -140, left: -100, pointerEvents: "none",
        }}
      />

      <Container maxWidth="lg" sx={{ position: "relative", zIndex: 2 }}>
        <Stack
          direction="row"
          spacing={1}
          flexWrap="wrap"
          useFlexGap
          sx={{ mb: { xs: 3, md: 4.5 }, justifyContent: { xs: "center", md: "flex-start" } }}
        >
          {[
            "۱. مشاوره و روان‌درمانی",
            "۲. زوج‌درمانی و خانواده",
            "۳. آزمون‌های روان‌شناسی",
            "۴. آکادمی رز دکتر",
          ].map((tabLabel, idx) => {
            const isSel = idx === activeIdx;
            return (
              <Button
                key={tabLabel}
                size="small"
                onClick={() => setActiveIdx(idx)}
                sx={{
                  borderRadius: "999px",
                  px: 2.2,
                  py: 0.85,
                  fontSize: 12.5,
                  fontWeight: isSel ? 800 : 600,
                  color: isSel ? "#FFFFFF" : "#5C4952",
                  background: isSel ? slide.accentGradient : "rgba(255, 255, 255, 0.85)",
                  border: isSel ? "1px solid transparent" : "1px solid rgba(223, 102, 116, 0.24)",
                  boxShadow: isSel ? "0 8px 20px -4px rgba(184, 59, 82, 0.42)" : "0 2px 8px rgba(0,0,0,0.04)",
                  transition: "all 0.25s ease",
                  gap: 0.8,
                  "&:hover": {
                    background: isSel ? slide.accentGradient : "#FFFFFF",
                    transform: "translateY(-2px)",
                  },
                }}
              >
                <Box component="span" sx={{ fontSize: 15 }}>{TAB_EMOJIS[idx]}</Box>
                <span>{tabLabel}</span>
              </Button>
            );
          })}
        </Stack>

        <Stack direction={{ xs: "column-reverse", md: "row" }} spacing={{ xs: 5, md: 6 }} alignItems="center">
          <Box key={slide.id} sx={{ flex: 1.15 }}>
            <Box
              sx={{
                display: "inline-flex", alignItems: "center", gap: 1,
                bgcolor: "rgba(255,255,255,0.92)", border: "1px solid rgba(223, 102, 116, 0.32)",
                borderRadius: "999px", px: 2.2, py: 0.75, mb: 2.5,
                boxShadow: "0 8px 20px rgba(184, 59, 82, 0.1)",
              }}
            >
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#B83B52" }} />
              <Typography variant="caption" fontWeight={800} sx={{ color: "#8E1F3A" }}>
                {slide.badge}
              </Typography>
            </Box>

            <Typography
              variant="h1"
              fontWeight={900}
              sx={{
                fontSize: { xs: 30, sm: 40, md: 48 },
                lineHeight: 1.35,
                color: "#251F2D",
                mb: 2.2,
              }}
            >
              {slide.title}{" "}
              <Box
                component="span"
                sx={{
                  display: "block",
                  background: slide.accentGradient,
                  WebkitBackgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                {slide.highlight}
              </Box>
            </Typography>

            <Typography
              variant="body1"
              sx={{
                color: "#5C4952",
                fontSize: { xs: 15, md: 16.5 },
                lineHeight: 2,
                maxWidth: 570,
                mb: 3.8,
              }}
            >
              {slide.desc}
            </Typography>

            <Stack direction={{ xs: "column", sm: "row" }} spacing={1.8} sx={{ mb: 4.5 }}>
              <Button
                href={slide.primaryHref}
                variant="contained"
                size="large"
                sx={{
                  px: 3.8,
                  py: 1.55,
                  fontSize: 15.5,
                  fontWeight: 800,
                  borderRadius: "16px",
                  background: slide.accentGradient,
                  boxShadow: "0 14px 28px -6px rgba(184, 59, 82, 0.48), inset 0 1px 0 rgba(255,255,255,0.45)",
                  "&:hover": {
                    transform: "translateY(-3px)",
                    boxShadow: "0 20px 36px -6px rgba(184, 59, 82, 0.6)",
                  },
                  transition: "all 0.25s ease",
                }}
              >
                📅 {slide.primaryText}
              </Button>
              <Button
                href={slide.secondaryHref}
                size="large"
                sx={{
                  px: 3.5,
                  py: 1.55,
                  fontSize: 15,
                  fontWeight: 800,
                  borderRadius: "16px",
                  color: "#8E1F3A",
                  bgcolor: "rgba(255, 255, 255, 0.9)",
                  border: "1.5px solid rgba(223, 102, 116, 0.35)",
                  boxShadow: "0 6px 16px rgba(184, 59, 82, 0.08)",
                  "&:hover": {
                    bgcolor: "#FFFFFF",
                    borderColor: "#B83B52",
                    transform: "translateY(-2px)",
                  },
                  transition: "all 0.25s ease",
                }}
              >
                {slide.secondaryText} ←
              </Button>
            </Stack>

            <Stack
              direction="row"
              spacing={{ xs: 2.5, md: 4 }}
              alignItems="center"
              sx={{
                p: 2,
                borderRadius: "22px",
                bgcolor: "rgba(255, 255, 255, 0.78)",
                backdropFilter: "blur(12px)",
                border: "1px solid rgba(223, 102, 116, 0.2)",
                maxWidth: 540,
              }}
            >
              {slide.metrics.map((m) => (
                <Box key={m.label} sx={{ flex: 1, textAlign: "center" }}>
                  <Typography variant="h6" fontWeight={900} sx={{ color: "#8E1F3A", lineHeight: 1.2 }}>
                    {m.value}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "#6B5E68", fontWeight: 700 }}>
                    {m.label}
                  </Typography>
                </Box>
              ))}
            </Stack>
          </Box>

          <Box
            className="rose-3d-perspective"
            onMouseMove={handleMouseMove}
            onMouseLeave={handleMouseLeave}
            sx={{ flex: 1, width: "100%", maxWidth: 510, position: "relative" }}
          >
            <Box
              className="rose-3d-card-stage"
              sx={{
                p: { xs: 2, md: 2.5 },
                transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <Box
                sx={{
                  position: "relative",
                  borderRadius: "24px",
                  overflow: "hidden",
                  boxShadow: "0 20px 45px -12px rgba(142, 31, 58, 0.28)",
                }}
              >
                <Box
                  component="img"
                  src={slide.cardImage}
                  alt={texts.brand}
                  sx={{
                    width: "100%",
                    height: { xs: 250, md: 340 },
                    objectFit: "cover",
                    display: "block",
                    transition: "transform 0.6s ease",
                  }}
                />
                <Box
                  sx={{
                    position: "absolute",
                    inset: 0,
                    background: "linear-gradient(180deg, rgba(37,31,45,0.05) 35%, rgba(142,31,58,0.88) 100%)",
                  }}
                />
                <Box sx={{ position: "absolute", bottom: 18, right: 18, left: 18, color: "#FFFFFF" }}>
                  <Chip
                    size="small"
                    label="🌹 رز دکتر | همراه سلامت روان شما"
                    sx={{
                      mb: 1,
                      bgcolor: "rgba(255,255,255,0.22)",
                      backdropFilter: "blur(8px)",
                      color: "#FFFFFF",
                      fontWeight: 700,
                      border: "1px solid rgba(255,255,255,0.35)",
                    }}
                  />
                  <Typography variant="h6" fontWeight={900} sx={{ lineHeight: 1.3 }}>
                    {slide.cardTitle}
                  </Typography>
                  <Typography variant="caption" sx={{ opacity: 0.92, display: "block", mt: 0.4 }}>
                    {slide.cardSubtitle}
                  </Typography>
                </Box>
              </Box>

              <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mt: 2, px: 0.5 }}>
                <Stack direction="row" spacing={1} alignItems="center">
                  <IconButton
                    size="small"
                    aria-label="اسلاید قبلی"
                    onClick={() => setActiveIdx((prev) => (prev - 1 + SLIDES.length) % SLIDES.length)}
                    sx={{
                      bgcolor: "#FDECEF",
                      color: "#8E1F3A",
                      border: "1px solid rgba(223,102,116,0.3)",
                      fontWeight: 900,
                      width: 34,
                      height: 34,
                      "&:hover": { bgcolor: "#DF6674", color: "#fff" },
                    }}
                  >
                    ›
                  </IconButton>
                  <IconButton
                    size="small"
                    aria-label="اسلاید بعدی"
                    onClick={() => setActiveIdx((prev) => (prev + 1) % SLIDES.length)}
                    sx={{
                      bgcolor: "#FDECEF",
                      color: "#8E1F3A",
                      border: "1px solid rgba(223,102,116,0.3)",
                      fontWeight: 900,
                      width: 34,
                      height: 34,
                      "&:hover": { bgcolor: "#DF6674", color: "#fff" },
                    }}
                  >
                    ‹
                  </IconButton>
                </Stack>

                <Stack direction="row" spacing={0.8} alignItems="center">
                  {SLIDES.map((s, idx) => (
                    <Box
                      key={s.id}
                      onClick={() => setActiveIdx(idx)}
                      sx={{
                        width: idx === activeIdx ? 28 : 9,
                        height: 9,
                        borderRadius: "999px",
                        cursor: "pointer",
                        background: idx === activeIdx ? slide.accentGradient : "rgba(223, 102, 116, 0.28)",
                        transition: "all 0.3s ease",
                      }}
                    />
                  ))}
                </Stack>

                <Typography variant="caption" fontWeight={800} sx={{ color: "#8E1F3A" }}>
                  {(activeIdx + 1).toLocaleString("fa-IR")} / {SLIDES.length.toLocaleString("fa-IR")}
                </Typography>
              </Stack>
            </Box>

            <Box
              className="rose-3d-floating-badge"
              sx={{
                display: { xs: "none", sm: "flex" },
                alignItems: "center",
                gap: 1.2,
                px: 2,
                py: 1.2,
                position: "absolute",
                top: -18,
                right: -18,
                zIndex: 3,
              }}
            >
              <Box
                sx={{
                  width: 36, height: 36, borderRadius: "12px",
                  background: slide.accentGradient, color: "#fff",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 18,
                }}
              >
                🔒
              </Box>
              <Box>
                <Typography variant="caption" fontWeight={900} sx={{ color: "#251F2D", display: "block" }}>
                  {slide.floatingTag}
                </Typography>
                <Typography variant="caption" sx={{ color: "#8E1F3A", fontSize: 10.5, fontWeight: 700 }}>
                  استانداردهای حرفه‌ای نظام روان‌شناسی
                </Typography>
              </Box>
            </Box>

            <Box
              className="rose-3d-floating-badge"
              sx={{
                display: { xs: "none", sm: "flex" },
                alignItems: "center",
                gap: 1,
                px: 1.8,
                py: 1,
                position: "absolute",
                bottom: 58,
                left: -20,
                zIndex: 3,
                animationDelay: "1.5s",
              }}
            >
              <Box
                sx={{
                  width: 10, height: 10, borderRadius: "50%",
                  bgcolor: "#2E7D32",
                  boxShadow: "0 0 0 4px rgba(46, 125, 50, 0.2)",
                }}
              />
              <Typography variant="caption" fontWeight={800} sx={{ color: "#251F2D" }}>
                پذیرش آنلاین هم‌اکنون فعال است
              </Typography>
            </Box>
          </Box>
        </Stack>
      </Container>
    </Box>
  );
}
