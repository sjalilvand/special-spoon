import {
  AppBar, Box, Button, Container, Drawer, IconButton, List, ListItem, Menu,
  MenuItem, Stack, Toolbar, Typography, useScrollTrigger,
} from "@mui/material";
import { Fragment, useEffect, useState } from "react";
import { SUGGESTED } from "../content/assets";
import AccessibilityPanel from "./AccessibilityPanel";
import { LANGS, useI18n, useSiteTexts } from "../i18n";
import { useA11y } from "../accessibility";

function LanguageIcon({ size = 20 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="none"
      aria-hidden sx={{ display: "block" }}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 12h18M12 3c2.8 2.6 4 5.7 4 9s-1.2 6.4-4 9c-2.8-2.6-4-5.7-4-9s1.2-6.4 4-9z"
        stroke="currentColor" strokeWidth="1.6" />
    </Box>
  );
}

function A11yIcon({ size = 20 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="none"
      aria-hidden sx={{ display: "block" }}>
      <circle cx="12" cy="5" r="2.2" fill="currentColor" />
      <path d="M4.5 9c5 1.4 10 1.4 15 0M12 10v4m0 0-3.4 6m3.4-6 3.4 6"
        stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </Box>
  );
}

/* ------------------------------------------------------------------
 * فاز ۱۳۳ — آیکن‌های منوی پیل + گل‌‌نگارهٔ رز (مطابق طرح مصوب کارفرما)
 * ------------------------------------------------------------------ */

function HomeIcon({ size = 22 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <path d="M11.3 3.3a1 1 0 0 1 1.4 0l8 7.5a1 1 0 0 1-1.37 1.46L19 11.8V19a2 2 0 0 1-2 2h-3v-5h-4v5H7a2 2 0 0 1-2-2v-7.2l-.33.46A1 1 0 0 1 3.3 10.8l8-7.5z" />
    </Box>
  );
}

function ServicesIcon({ size = 19 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <rect x="3" y="3" width="8" height="8" rx="2.4" />
      <rect x="13" y="3" width="8" height="8" rx="2.4" />
      <rect x="3" y="13" width="8" height="8" rx="2.4" />
      <rect x="13" y="13" width="8" height="8" rx="2.4" />
    </Box>
  );
}

function CounselorsIcon({ size = 19 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M9 13.2c3.4 0 6.2 1.9 6.2 4.3V20H2.8v-2.5c0-2.4 2.8-4.3 6.2-4.3z" />
      <circle cx="17.2" cy="9" r="2.6" />
      <path d="M17.4 13.6c2.3.4 4 1.9 4 3.9V20h-4.4v-2.5c0-1.5-.6-2.8-1.6-3.8.6-.08 1.3-.1 2-.1z" />
    </Box>
  );
}

function AcademyIcon({ size = 19 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <path d="M12 3.2 1.5 8.6 12 14l8.6-4.4V15h1.9V8.6L12 3.2z" />
      <path d="M5.6 12.6v3.1c0 1.9 2.9 3.4 6.4 3.4s6.4-1.5 6.4-3.4v-3.1L12 16.2l-6.4-3.6z" />
    </Box>
  );
}

function AboutIcon({ size = 19 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <circle cx="12" cy="12" r="10" opacity=".16" />
      <circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
      <circle cx="12" cy="7.6" r="1.35" />
      <rect x="10.9" y="10.4" width="2.2" height="7" rx="1.1" />
    </Box>
  );
}

function ContactIcon({ size = 18 }: { size?: number }) {
  return (
    <Box component="svg" viewBox="0 0 24 24" width={size} height={size} fill="currentColor"
      aria-hidden sx={{ display: "block" }}>
      <path d="M6.6 3.2c.7-.2 1.5.1 1.9.8l1.8 3.2c.4.7.2 1.6-.4 2.1l-1.3 1.1a13 13 0 0 0 4.9 4.9l1.1-1.3c.5-.6 1.4-.8 2.1-.4l3.2 1.8c.7.4 1 1.2.8 1.9l-.7 2.4c-.2.8-1 1.3-1.8 1.3C10.4 20.8 3.2 13.6 3.2 5.7c0-.8.5-1.6 1.3-1.8l2.1-.7z" />
    </Box>
  );
}

/** گل‌نگارهٔ رز انتهای پیل — برداری و سبک، هم‌رنگ هویت صورتی رز دکتر */
function RoseArtwork() {
  return (
    <Box component="svg" className="rp-art" viewBox="0 0 150 60" preserveAspectRatio="none"
      aria-hidden sx={{ display: "block" }}>
      <defs>
        <clipPath id="rp-clip"><rect x="0" y="0" width="150" height="60" rx="30" /></clipPath>
        <linearGradient id="rp-bg" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#FAD3E2" />
          <stop offset="0.75" stopColor="#FEE9F1" />
          <stop offset="1" stopColor="#FFF4F8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <g clipPath="url(#rp-clip)">
        <rect width="150" height="60" fill="url(#rp-bg)" />
        {/* ساقه و برگ‌ها */}
        <path d="M20 56 C 34 46, 28 34, 46 30" stroke="#9CCFA8" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <ellipse cx="54" cy="24" rx="8.5" ry="4.6" fill="#A8D5B0" transform="rotate(-26 54 24)" />
        <ellipse cx="27" cy="47" rx="7.5" ry="4.2" fill="#BFE3C5" transform="rotate(22 27 47)" />
        <ellipse cx="67" cy="35" rx="6.5" ry="3.7" fill="#8FCB9F" transform="rotate(-16 67 35)" opacity=".92" />
        {/* رز اصلی — مارپیچ گلبرگ */}
        <circle cx="35" cy="31" r="16.5" fill="#F7B9CF" />
        <circle cx="35" cy="31" r="12" fill="#F19CBB" />
        <path d="M35 21.5 a9.5 9.5 0 1 1 -9.5 9.5 a6.8 6.8 0 1 0 6.8 -6.8 a4.3 4.3 0 1 1 -4.3 4.3"
          fill="none" stroke="#E76D9C" strokeWidth="2.4" strokeLinecap="round" />
        {/* رز کوچک دوم */}
        <circle cx="62" cy="44" r="8.5" fill="#F9C6D8" />
        <circle cx="62" cy="44" r="5.2" fill="#F19CBB" />
        <path d="M62 39.5 a4.6 4.6 0 1 1 -4.6 4.6" fill="none" stroke="#E76D9C" strokeWidth="1.9" strokeLinecap="round" />
        {/* غنچه و نقطه‌های تزئینی */}
        <path d="M79 27 q4.5 -8 10.5 -2 q-2.4 6.4 -10.5 2z" fill="#F7B9CF" />
        <circle cx="112" cy="46" r="2.8" fill="#F5C7D9" opacity=".85" />
        <circle cx="97" cy="15" r="2.2" fill="#F5C7D9" opacity=".7" />
        <circle cx="124" cy="24" r="1.7" fill="#F5C7D9" opacity=".55" />
      </g>
    </Box>
  );
}

function ScrollProgress() {
  const [w, setW] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const h = document.documentElement;
      const max = h.scrollHeight - h.clientHeight;
      setW(max > 0 ? (h.scrollTop / max) * 100 : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <Box className="scroll-progress" sx={{ width: `${w}%` }} aria-hidden />;
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const [centersAnchor, setCentersAnchor] = useState<null | HTMLElement>(null);
  const [langAnchor, setLangAnchor] = useState<null | HTMLElement>(null);
  const raised = useScrollTrigger({ disableHysteresis: true, threshold: 8 });
  const { t, lang, setLang } = useI18n();
  const { openPanel: openA11yPanel } = useA11y();
  const tx = useSiteTexts();

  const centersMenu = (
    <>
      <MenuItem component="a" href="/academy" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 700, minWidth: 230, borderRadius: 1.5, mx: 0.5, my: 0.25 }}>
        <Box component="span" sx={{ mr: 1 }} aria-hidden>🎓</Box>
        {t("آکادمی رز — دوره‌های آموزشی")}
      </MenuItem>
      <MenuItem component="a" href="/tests" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 700 }}>
        🧠 {t("فروشگاه آزمون‌های روان‌شناسی")}
      </MenuItem>
      <MenuItem component="a" href="/clinics" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 700, minWidth: 230, borderRadius: 1.5, mx: 0.5, my: 0.25 }}>
        <Box component="span" sx={{ mr: 1 }} aria-hidden>🏥</Box>
        {t("کلینیک‌ها و شعب")}
      </MenuItem>
    </>
  );

  // فاز ۱۳۳ — گزینه‌های پیل منو (ترتیب و عنوان دقیقاً مطابق طرح مصوب)
  const pillItems = [
    { id: "services", label: t("خدمات ما"), href: "/#services", icon: <ServicesIcon /> },
    { id: "counselors", label: t("مشاوران"), href: "/#counselors", icon: <CounselorsIcon /> },
    { id: "academy", label: t("آموزش‌ها"), href: "/academy", icon: <AcademyIcon /> },
    { id: "about", label: t("درباره ما"), href: "/#about", icon: <AboutIcon /> },
    { id: "contact", label: t("تماس با ما"), href: "/#contact", icon: <ContactIcon /> },
  ];

  return (
    <>
      <ScrollProgress />
      <Box sx={{ background: "linear-gradient(90deg,#831843,#BE185D 55%,#7C2D12)", color: "#fff", py: 0.75, textAlign: "center" }}>
        <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.2 }}>
          ✦ {tx.texts.topbar}
        </Typography>
      </Box>

      {/* فاز ۱۳۳ — نوار شفاف؛ پیلِ صورتیِ منو خودش هویت بصری را می‌سازد */}
      {/* فاز ۱۳۳ب — Container به xl ارتقا یافت: در lg (سقف ۱۲۰۰px) جمع‌عرض لوگو+پیل+دکمه‌ها
          بیش از ظرفیت بود و flexbox دکمه‌های «ورود/رزرو» را به دو خط می‌شکست (عارضهٔ اسکرین‌شات کارفرما) */}
      <AppBar position="sticky" elevation={0} sx={{ bgcolor: "transparent", boxShadow: "none", borderBottom: "none", backdropFilter: "none" }}>
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ gap: 0.75, minHeight: { xs: 66, md: 86 }, alignItems: "center", py: 1 }}>
            <Box
              component="a"
              href="/"
              aria-label={t("بازگشت به صفحه اصلی")}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.2,
                textDecoration: "none",
                color: "inherit",
                borderRadius: "14px",
                px: 0.4,
                py: 0.3,
                transition: "transform .2s ease",
                "&:hover": { transform: "translateY(-1px)" },
              }}
            >
              {SUGGESTED.logo ? (
                <Box component="img" src={SUGGESTED.logo} alt={tx.texts.brand} sx={{ height: 44 }} />
              ) : (
                <Typography variant="h6" fontWeight={900} sx={{ color: "#8E1F3A" }}>
                  {tx.texts.brand}
                </Typography>
              )}
            </Box>

            <Box sx={{ flexGrow: 1 }} />

            {/* پیل منو — مطابق طرح مصوب: دایرهٔ خانه، آیتم‌ها با آیکن و جداکننده، گل‌نگارهٔ رز در انتها */}
            <Box className={`rose-pill-nav${raised ? " rose-pill-nav--raised" : ""}`}
              sx={{ display: { xs: "none", lg: "flex" } }}>
              <RoseArtwork />
              <Box component="a" href="/" className="rp-home" aria-label={t("صفحه اصلی")}>
                <HomeIcon />
              </Box>
              <span className="rp-sep" aria-hidden />
              {pillItems.map((item) => (
                <Fragment key={item.id}>
                  <Box component="a" href={item.href} className="rp-item">
                    {item.icon}
                    <span>{item.label}</span>
                  </Box>
                  <span className="rp-sep" aria-hidden />
                </Fragment>
              ))}
              <Box
                className="rp-item rp-item--menu"
                role="button"
                tabIndex={0}
                aria-haspopup="true"
                aria-expanded={!!centersAnchor}
                onClick={(e) => setCentersAnchor(e.currentTarget)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") setCentersAnchor(e.currentTarget); }}
              >
                {t("مراکز مشاوره رز")}
                <Box component="span" sx={{ fontSize: 11, lineHeight: 1 }} aria-hidden>▾</Box>
              </Box>
            </Box>

            <Box sx={{ flexGrow: 1 }} />

            <IconButton
              onClick={(e) => setLangAnchor(e.currentTarget)}
              aria-label={t("زبان رابط کاربری")}
              aria-haspopup="true"
              size="small"
              sx={{
                color: "#8E1F3A",
                bgcolor: "#FFF5F7",
                border: "1px solid rgba(223,102,116,0.28)",
                borderRadius: "12px",
                p: 0.9,
                "&:hover": { bgcolor: "#FDECEF" },
              }}
            >
              <LanguageIcon />
            </IconButton>
            <Menu
              anchorEl={langAnchor}
              open={!!langAnchor}
              onClose={() => setLangAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
              transformOrigin={{ vertical: "top", horizontal: "left" }}
              sx={{ mt: 1 }}
            >
              {LANGS.map((l) => (
                <MenuItem key={l.code} selected={lang === l.code}
                  onClick={() => { setLang(l.code); setLangAnchor(null); }}
                  sx={{ fontWeight: lang === l.code ? 800 : 600, minWidth: 150 }}>
                  {l.label}
                </MenuItem>
              ))}
            </Menu>

            <IconButton
              onClick={openA11yPanel}
              aria-label={t("تنظیمات توان‌خواهی و شخصی‌سازی")}
              size="small"
              sx={{
                color: "#8E1F3A",
                bgcolor: "#FFF5F7",
                border: "1px solid rgba(223,102,116,0.28)",
                borderRadius: "12px",
                p: 0.9,
                "&:hover": { bgcolor: "#FDECEF" },
              }}
            >
              <A11yIcon />
            </IconButton>

            <Button
              href="/panel/"
              variant="outlined"
              size="small"
              sx={{
                display: { xs: "none", xl: "inline-flex" },
                borderColor: "rgba(142,31,58,0.35)",
                color: "#8E1F3A",
                fontWeight: 800,
                borderRadius: "12px",
                px: 1.8,
                "&:hover": { borderColor: "#8E1F3A", bgcolor: "rgba(142,31,58,.06)", transform: "translateY(-1px)" },
                transition: "all .2s ease",
              }}
            >
              {t("ورود به سامانه")}
            </Button>
            <Button
              href="/booking"
              variant="contained"
              size="small"
              className="shine-btn"
              sx={{
                display: { xs: "none", sm: "inline-flex" },
                px: 2.2,
                py: 0.85,
                borderRadius: "12px",
                fontWeight: 800,
                background: "linear-gradient(135deg,#8E1F3A 0%,#C8445B 100%)",
                boxShadow: "0 8px 18px -6px rgba(142,31,58,0.45)",
              }}
            >
              {t("رزرو نوبت")}
            </Button>

            <IconButton
              onClick={() => setOpen(true)}
              sx={{ display: { lg: "none" }, color: "#8E1F3A" }}
              aria-label={t("باز کردن منو")}
            >
              <Box sx={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                <Box sx={{ width: 20, height: 2, bgcolor: "currentColor", borderRadius: 2 }} />
                <Box sx={{ width: 20, height: 2, bgcolor: "currentColor", borderRadius: 2 }} />
                <Box sx={{ width: 14, height: 2, bgcolor: "currentColor", borderRadius: 2 }} />
              </Box>
            </IconButton>
          </Toolbar>
        </Container>
      </AppBar>

      <Menu
        anchorEl={centersAnchor}
        open={!!centersAnchor}
        onClose={() => setCentersAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
        PaperProps={{
          sx: {
            mt: 1,
            borderRadius: "18px",
            border: "1px solid rgba(223,102,116,0.22)",
            boxShadow: "0 16px 36px -10px rgba(142,31,58,0.18)",
          },
        }}
      >
        {centersMenu}
      </Menu>

      <Drawer
        anchor="right"
        open={open}
        onClose={() => setOpen(false)}
        PaperProps={{
          sx: {
            width: 300,
            p: 2,
            background: "linear-gradient(180deg,#FFFFFF 0%,#FFF7F9 100%)",
          },
        }}
      >
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Box component="a" href="/" onClick={() => setOpen(false)} sx={{ textDecoration: "none" }}>
            <Typography variant="h6" fontWeight={900} sx={{ color: "#8E1F3A" }}>{tx.texts.brand}</Typography>
          </Box>
          <IconButton onClick={() => setOpen(false)} aria-label={t("بستن منو")}>
            <Box component="span" sx={{ fontSize: 20, lineHeight: 1 }}>✕</Box>
          </IconButton>
        </Stack>
        <Stack direction="row" spacing={1} mb={2}>
          <Button size="small" variant="outlined" startIcon={<LanguageIcon size={16} />}
            onClick={(e) => setLangAnchor(e.currentTarget)}
            aria-label={t("زبان رابط کاربری")}
            sx={{ flex: 1, borderRadius: "12px", fontWeight: 700 }}>
            {LANGS.find((l) => l.code === lang)?.label}
          </Button>
          <Button size="small" variant="outlined" startIcon={<A11yIcon size={16} />}
            onClick={() => { setOpen(false); openA11yPanel(); }}
            aria-label={t("تنظیمات توان‌خواهی و شخصی‌سازی")}
            sx={{ flex: 1, borderRadius: "12px", fontWeight: 700 }}>
            {t("توان‌خواهی")}
          </Button>
        </Stack>
        <Menu
          anchorEl={langAnchor}
          open={Boolean(langAnchor) && open}
          onClose={() => setLangAnchor(null)}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
        >
          {LANGS.map((l) => (
            <MenuItem key={l.code} selected={lang === l.code}
              onClick={() => { setLang(l.code); setLangAnchor(null); }}
              sx={{ fontWeight: lang === l.code ? 800 : 600, minWidth: 150 }}>
              {l.label}
            </MenuItem>
          ))}
        </Menu>
        <List sx={{ mb: 2 }}>
          <ListItem component="a" href="/" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "#8E1F3A", fontWeight: 800, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
            🏠 {t("صفحه اصلی")}
          </ListItem>
          <ListItem sx={{ borderRadius: 2, fontWeight: 800, color: "#8E1F3A", mb: 0.5 }}>
            {t("مراکز مشاوره رز")}
          </ListItem>
          <ListItem component="a" href="/academy" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🎓 {t("آکادمی رز — دوره‌های آموزشی")}
          </ListItem>
          <ListItem component="a" href="/tests" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🧠 {t("آزمون‌های روان‌شناسی")}
          </ListItem>
          <ListItem component="a" href="/clinics" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🏥 {t("کلینیک‌ها و شعب")}
          </ListItem>
          <ListItem component="a" href="/payment-rules" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
            {t("قوانین پرداخت و استرداد وجه")}
          </ListItem>
          {tx.texts.nav.filter((n) => n.id !== "academy" && n.id !== "tests").map((n) => (
            <ListItem key={n.id} component="a" href={`/#${n.id}`} onClick={() => setOpen(false)}
              sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
              {n.label}
            </ListItem>
          ))}
        </List>
        <Stack spacing={1.2}>
          <Button href="/booking" variant="contained" fullWidth sx={{ borderRadius: "12px", fontWeight: 800 }}>{t("رزرو نوبت")}</Button>
          <Button href="/panel/" variant="outlined" fullWidth sx={{ borderRadius: "12px", borderColor: "secondary.main", color: "secondary.main", fontWeight: 800 }}>
            {t("ورود به سامانه")}
          </Button>
        </Stack>
      </Drawer>
      <AccessibilityPanel />
    </>
  );
}
