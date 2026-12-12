import {
  AppBar, Box, Button, Container, Drawer, IconButton, List, ListItem, Menu,
  MenuItem, Stack, Toolbar, Typography, useScrollTrigger,
} from "@mui/material";
import { useEffect, useState } from "react";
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
      <MenuItem component="a" href="/tests" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 700 }}>
        🧠 {t("فروشگاه آزمون‌های روان‌شناسی")}
      </MenuItem>
      </MenuItem>
      <MenuItem component="a" href="/clinics" onClick={() => setCentersAnchor(null)}
        sx={{ fontWeight: 700, minWidth: 230, borderRadius: 1.5, mx: 0.5, my: 0.25 }}>
        <Box component="span" sx={{ mr: 1 }} aria-hidden>🏥</Box>
        {t("کلینیک‌ها و شعب")}
      </MenuItem>
    </>
  );

  return (
    <>
      <ScrollProgress />
      <Box sx={{ background: "linear-gradient(90deg,#831843,#BE185D 55%,#7C2D12)", color: "#fff", py: 0.75, textAlign: "center" }}>
        <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.2 }}>
          ✦ {tx.texts.topbar}
        </Typography>
      </Box>

      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: raised ? "rgba(255,255,255,0.97)" : "rgba(255,255,255,0.90)",
          backdropFilter: "blur(14px)",
          borderBottom: "1px solid rgba(223,102,116,0.22)",
          boxShadow: raised ? "0 12px 32px -8px rgba(142,31,58,0.14)" : "0 4px 18px -10px rgba(142,31,58,0.08)",
          transition: "background .25s ease, box-shadow .25s ease",
        }}
      >
        <Container maxWidth="lg">
          <Toolbar disableGutters sx={{ gap: 1, minHeight: { xs: 66, md: 74 } }}>
            <Box
              component="a"
              href="/"
              aria-label={t("بازگشت به صفحه اصلی")}
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 1.2,
                flexGrow: 1,
                textDecoration: "none",
                color: "inherit",
                borderRadius: "14px",
                px: 0.6,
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
              <Typography variant="caption" color="text.secondary" sx={{ display: { xs: "none", lg: "block" }, fontWeight: 600 }}>
                {tx.texts.brandSub}
              </Typography>
            </Box>

            {tx.texts.nav.filter((n) => n.id !== "academy" && n.id !== "tests").map((n) => (
              <Button
                key={n.id}
                href={n.id === "home" ? "/" : `/#${n.id}`}
                className="nav-link"
                sx={{
                  color: "text.primary",
                  display: { xs: "none", lg: "inline-flex" },
                  fontWeight: 700,
                  fontSize: 14,
                  borderRadius: "12px",
                  "&:hover": { color: "#8E1F3A", bgcolor: "rgba(223,102,116,0.08)" },
                }}
              >
                {n.label}
              </Button>
            ))}

            <Button
              href="/tests"
              className="nav-link"
              sx={{
                color: "text.primary",
                display: { xs: "none", lg: "inline-flex" },
                fontWeight: 700,
                fontSize: 14,
                borderRadius: "12px",
                "&:hover": { color: "#8E1F3A", bgcolor: "rgba(223,102,116,0.08)" },
              }}
            >
              🧠 {t("آزمون‌ها")}
            </Button>
            <Button
              onClick={(e) => setCentersAnchor(e.currentTarget)}
              aria-haspopup="true"
              aria-expanded={!!centersAnchor}
              className="nav-link"
              sx={{
                color: "text.primary",
                display: { xs: "none", lg: "inline-flex" },
                fontWeight: 700,
                fontSize: 14,
                gap: 0.4,
                borderRadius: "12px",
                "&:hover": { color: "#8E1F3A", bgcolor: "rgba(223,102,116,0.08)" },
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
                display: { xs: "none", md: "inline-flex" },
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
                px: 2.4,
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
