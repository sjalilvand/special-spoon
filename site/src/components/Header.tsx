import {
  AppBar, Box, Button, Container, Drawer, IconButton, List, ListItem, Menu,
  MenuItem, Stack, Toolbar, Typography, useScrollTrigger,
} from "@mui/material";
import { useEffect, useState } from "react";
import { SUGGESTED } from "../content/assets";
import AccessibilityPanel from "./AccessibilityPanel";
import { LANGS, useI18n, useSiteTexts } from "../i18n";
import { useA11y } from "../accessibility";

// فاز ۱۲۷ — آیکن‌های inline (سایت وابستگی @mui/icons-material ندارد)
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

/** نوار پیشرفت اسکرول بالای صفحه */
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
  // فاز ۱۰۴ — منوی کشویی «مراکز مشاوره رز»
  const [centersAnchor, setCentersAnchor] = useState<null | HTMLElement>(null);
  // فاز ۱۲۷ — منوی انتخاب زبان
  const [langAnchor, setLangAnchor] = useState<null | HTMLElement>(null);
  const raised = useScrollTrigger({ disableHysteresis: true, threshold: 8 });
  const { t, lang, setLang } = useI18n();
  const { openPanel: openA11yPanel } = useA11y();
  const tx = useSiteTexts();

  const centersMenu = (
    <>
      <MenuItem component="a" href="/academy" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 600, minWidth: 220 }}>
        <Box component="span" sx={{ mr: 1 }} aria-hidden>🎓</Box>
        {t("آکادمی رز — دوره‌های آموزشی")}
      </MenuItem>
      <MenuItem component="a" href="/clinics" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 600, minWidth: 220 }}>
        <Box component="span" sx={{ mr: 1 }} aria-hidden>🏥</Box>
        {t("کلینیک‌ها و شعب")}
      </MenuItem>
    </>
  );

  return (
    <>
      <ScrollProgress />
      {/* نوار اطلاع‌رسانی بالای سایت */}
      <Box sx={{ background: "linear-gradient(90deg,#831843,#BE185D 55%,#1E40AF)", color: "#fff", py: 0.7, textAlign: "center" }}>
        <Typography variant="caption" sx={{ fontWeight: 600, letterSpacing: 0.2 }}>
          ✦ {tx.texts.topbar}
        </Typography>
      </Box>

      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: raised ? "rgba(255,255,255,0.97)" : "rgba(255,255,255,0.88)",
          backdropFilter: "blur(12px)",
          borderBottom: "1px solid #f3dce2",
          boxShadow: raised ? "0 10px 30px rgba(124,39,64,.08)" : "none",
          transition: "background .25s ease, box-shadow .25s ease",
        }}
      >
        <Container maxWidth="lg">
          <Toolbar disableGutters sx={{ gap: 1, minHeight: { xs: 64, md: 72 } }}>
            <Stack direction="row" alignItems="center" spacing={1.2} sx={{ flexGrow: 1 }}>
              {SUGGESTED.logo ? (
                <Box component="img" src={SUGGESTED.logo} alt={tx.texts.brand} sx={{ height: 44 }} />
              ) : (
                <Typography variant="h6" fontWeight={800} color="primary">
                  {tx.texts.brand}
                </Typography>
              )}
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "none", lg: "block" } }}>
                {tx.texts.brandSub}
              </Typography>
            </Stack>

            {/* فاز ۱۰۴ — مدخل anchor «آکادمی» در متن‌های منتشرشده هم می‌تواند
                بماند؛ در رندر حذف می‌شود تا با منوی تجمیعی تکراری نشود */}
            {tx.texts.nav.filter((n) => n.id !== "academy").map((n) => (
              <Button
                key={n.id}
                href={`#${n.id}`}
                className="nav-link"
                sx={{
                  color: "text.primary",
                  display: { xs: "none", lg: "inline-flex" },
                  fontWeight: 600,
                  fontSize: 14.5,
                  "&:hover": { color: "primary.main", bgcolor: "transparent" },
                }}
              >
                {n.label}
              </Button>
            ))}

            {/* فاز ۱۰۴ — الزام کارفرما: دو مدخل تکراری «آکادمی» و «کلینیک‌ها»
                زیر یک منوی «مراکز مشاوره رز» تجمیع شدند */}
            <Button
              onClick={(e) => setCentersAnchor(e.currentTarget)}
              aria-haspopup="true"
              aria-expanded={!!centersAnchor}
              className="nav-link"
              sx={{
                color: "text.primary",
                display: { xs: "none", lg: "inline-flex" },
                fontWeight: 600,
                fontSize: 14.5,
                gap: 0.4,
                "&:hover": { color: "primary.main", bgcolor: "transparent" },
              }}
            >
              {t("مراکز مشاوره رز")}
              <Box component="span" sx={{ fontSize: 11, lineHeight: 1 }} aria-hidden>▾</Box>
            </Button>
            <Menu
              anchorEl={centersAnchor}
              open={!!centersAnchor}
              onClose={() => setCentersAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              transformOrigin={{ vertical: "top", horizontal: "right" }}
              sx={{ mt: 1 }}
            >
              {centersMenu}
            </Menu>

            {/* فاز ۱۲۷ — انتخاب زبان به‌صورت آیکن در بالای منو */}
            <IconButton
              onClick={(e) => setLangAnchor(e.currentTarget)}
              aria-label={t("زبان رابط کاربری")}
              aria-haspopup="true"
              size="small"
              sx={{ color: "text.primary", border: "1px solid #e8d5dc", borderRadius: "12px", p: 0.9 }}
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

            {/* فاز ۱۲۷ — پنل شخصی‌سازی و توان‌خواهی */}
            <IconButton
              onClick={openA11yPanel}
              aria-label={t("تنظیمات توان‌خواهی و شخصی‌سازی")}
              size="small"
              sx={{ color: "text.primary", border: "1px solid #e8d5dc", borderRadius: "12px", p: 0.9 }}
            >
              <A11yIcon />
            </IconButton>

            <Button
              href="/panel/"
              variant="outlined"
              size="small"
              sx={{
                display: { xs: "none", md: "inline-flex" },
                borderColor: "#d9c9e2",
                color: "secondary.main",
                fontWeight: 700,
                "&:hover": { borderColor: "secondary.main", bgcolor: "rgba(92,74,110,.06)", transform: "translateY(-1px)" },
                transition: "all .2s ease",
              }}
            >
              {t("ورود به سامانه")}
            </Button>
            <Button href="/booking" variant="contained" size="small" className="shine-btn" sx={{ display: { xs: "none", sm: "inline-flex" }, px: 2.2 }}>
              {t("رزرو نوبت")}
            </Button>

            {/* دکمه همبرگری — بدون وابستگی به @mui/icons-material */}
            <IconButton
              onClick={() => setOpen(true)}
              sx={{ display: { lg: "none" }, color: "primary.main" }}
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

      {/* فاز ۱۰۲ — سند UI/UX: منوی کشویی در چیدمان راست‌به‌چپ از لبهٔ راست باز می‌شود */}
      <Drawer anchor="right" open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: 300, p: 2 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6" fontWeight={800} color="primary">{tx.texts.brand}</Typography>
          <IconButton onClick={() => setOpen(false)} aria-label={t("بستن منو")}>
            <Box component="span" sx={{ fontSize: 20, lineHeight: 1 }}>✕</Box>
          </IconButton>
        </Stack>
        {/* فاز ۱۲۷ — زبان و توان‌خواهی داخل منوی موبایل */}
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
          {/* فاز ۱۰۴ — تجمیع دو مدخل تکراری «آکادمی» و «کلینیک‌ها» زیر «مراکز مشاوره رز» */}
          <ListItem sx={{ borderRadius: 2, fontWeight: 800, color: "primary.main", mb: 0.5 }}>
            {t("مراکز مشاوره رز")}
          </ListItem>
          <ListItem component="a" href="/academy" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🎓 {t("آکادمی رز — دوره‌های آموزشی")}
          </ListItem>
          <ListItem component="a" href="/clinics" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🏥 {t("کلینیک‌ها و شعب")}
          </ListItem>
          <ListItem component="a" href="/payment-rules" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
            {t("قوانین پرداخت و استرداد وجه")}
          </ListItem>
          {tx.texts.nav.filter((n) => n.id !== "academy").map((n) => (
            <ListItem key={n.id} component="a" href={`#${n.id}`} onClick={() => setOpen(false)}
              sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
              {n.label}
            </ListItem>
          ))}
        </List>
        <Stack spacing={1.2}>
          <Button href="/booking" variant="contained" fullWidth>{t("رزرو نوبت")}</Button>
          <Button href="/panel/" variant="outlined" fullWidth sx={{ borderColor: "secondary.main", color: "secondary.main" }}>
            {t("ورود به سامانه")}
          </Button>
        </Stack>
      </Drawer>
      <AccessibilityPanel />
    </>
  );
}
