import {
  AppBar, Box, Button, Container, Drawer, IconButton, List, ListItem, Menu,
  MenuItem, Stack, Toolbar, Typography, useScrollTrigger,
} from "@mui/material";
import { useEffect, useState } from "react";
import { SUGGESTED } from "../content/assets";
import { texts } from "../content/texts";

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

const arrow3dItemSx = {
  position: "relative",
  display: { xs: "none", lg: "inline-flex" },
  alignItems: "center",
  justifyContent: "center",
  whiteSpace: "nowrap",
  px: "20px",
  py: "7.5px",
  mx: "-2px",
  minWidth: "auto",
  borderRadius: 0,
  fontWeight: 700,
  fontSize: 13.5,
  color: "#3A222B",
  clipPath: "polygon(11px 0%, 100% 0%, calc(100% - 11px) 50%, 100% 100%, 11px 100%, 0% 50%)",
  background: "linear-gradient(145deg, #FFFFFF 0%, #FDECEF 65%, #FAD5DC 100%)",
  filter: "drop-shadow(0 4px 6px rgba(184, 59, 82, 0.18))",
  overflow: "hidden",
  transition: "all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)",
  "&::before": {
    content: '""',
    position: "absolute",
    top: 0,
    right: "-120%",
    width: "80%",
    height: "100%",
    background: "linear-gradient(120deg, transparent 0%, rgba(255,255,255,0.85) 50%, transparent 100%)",
    transform: "skewX(-22deg)",
    transition: "right 0.55s ease",
    pointerEvents: "none",
  },
  "&:hover": {
    background: "linear-gradient(135deg, #B83B52 0%, #DF6674 55%, #F2958D 100%)",
    color: "#FFFFFF",
    transform: "translateY(-3px) scale(1.04)",
    filter: "drop-shadow(0 8px 14px rgba(223, 102, 116, 0.45))",
    zIndex: 5,
    "&::before": {
      right: "140%",
    },
  },
  "&:active": {
    transform: "translateY(0) scale(0.98)",
  },
};

export default function Header() {
  const [open, setOpen] = useState(false);
  const [centersAnchor, setCentersAnchor] = useState<null | HTMLElement>(null);
  const raised = useScrollTrigger({ disableHysteresis: true, threshold: 8 });

  return (
    <>
      <ScrollProgress />
      <Box
        sx={{
          background: "linear-gradient(90deg, #9F2B48 0%, #DF6674 50%, #E88974 100%)",
          color: "#fff",
          py: 0.75,
          textAlign: "center",
          boxShadow: "0 2px 10px rgba(159, 43, 72, 0.22)",
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 700, letterSpacing: 0.2 }}>
          ✦ {texts.topbar}
        </Typography>
      </Box>

      <AppBar
        position="sticky"
        elevation={0}
        sx={{
          bgcolor: raised ? "rgba(255, 250, 251, 0.94)" : "rgba(255, 250, 251, 0.82)",
          backdropFilter: "blur(20px) saturate(160%)",
          borderBottom: "1.5px solid rgba(223, 102, 116, 0.22)",
          boxShadow: raised ? "0 12px 32px rgba(184, 59, 82, 0.12)" : "0 4px 18px rgba(184, 59, 82, 0.05)",
          transition: "all .25s ease",
        }}
      >
        <Container maxWidth="xl">
          <Toolbar disableGutters sx={{ gap: 0.6, minHeight: { xs: 64, md: 74 } }}>
            <Stack
              component="a"
              href="/"
              direction="row"
              alignItems="center"
              spacing={1.2}
              sx={{ flexGrow: 1, textDecoration: "none", mr: 1 }}
            >
              {SUGGESTED.logo ? (
                <Box component="img" src={SUGGESTED.logo} alt={texts.brand} sx={{ height: 44 }} />
              ) : (
                <Typography variant="h6" fontWeight={900} color="primary">
                  {texts.brand}
                </Typography>
              )}
            </Stack>

            {texts.nav.filter((n) => n.id !== "academy").map((n) => (
              <Button key={n.id} href={`/${n.id === "top" ? "" : "#" + n.id}`} className="nav-link" sx={arrow3dItemSx}>
                {n.label}
              </Button>
            ))}

            <Button
              onClick={(e) => setCentersAnchor(e.currentTarget)}
              aria-haspopup="true"
              aria-expanded={!!centersAnchor}
              className="nav-link"
              sx={{ ...arrow3dItemSx, gap: 0.5 }}
            >
              مراکز مشاوره رز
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
                  mt: 1.2,
                  borderRadius: "18px",
                  bgcolor: "rgba(255,255,255,0.95)",
                  backdropFilter: "blur(16px)",
                  border: "1px solid rgba(223,102,116,0.25)",
                  boxShadow: "0 18px 40px rgba(184,59,82,0.18)",
                },
              }}
            >
              <MenuItem component="a" href="/academy" onClick={() => setCentersAnchor(null)} sx={{ fontWeight: 700, minWidth: 230, py: 1.2 }}>
                <Box component="span" sx={{ mr: 1 }} aria-hidden>🎓</Box>
                آکادمی رز — دوره‌های آموزشی
              </MenuItem>
              <MenuItem component="a" href="/clinics" onClick={() => setCentersAnchor(null)} sx={{ fontWeight: 700, minWidth: 230, py: 1.2 }}>
                <Box component="span" sx={{ mr: 1 }} aria-hidden>🏥</Box>
                کلینیک‌ها و شعب
              </MenuItem>
            </Menu>

            <Button
              href="/panel/"
              variant="outlined"
              size="small"
              sx={{
                display: { xs: "none", md: "inline-flex" },
                whiteSpace: "nowrap",
                mr: 1,
                px: 2.2,
                py: 0.9,
                borderRadius: "14px",
                border: "1.5px solid rgba(223, 102, 116, 0.45)",
                borderBottom: "3px solid rgba(223, 102, 116, 0.55)",
                bgcolor: "rgba(255, 245, 247, 0.9)",
                color: "#B83B52",
                fontWeight: 800,
                boxShadow: "0 6px 14px rgba(223, 102, 116, 0.14)",
                "&:hover": {
                  borderColor: "#DF6674",
                  bgcolor: "#FDECEF",
                  transform: "translateY(-2px)",
                },
                transition: "all .22s ease",
              }}
            >
              ورود به سامانه
            </Button>

            <Button
              href="/booking"
              variant="contained"
              size="small"
              className="shine-btn"
              sx={{
                display: { xs: "none", sm: "inline-flex" },
                whiteSpace: "nowrap",
                px: 2.5,
                py: 0.95,
                borderRadius: "14px",
                background: "linear-gradient(135deg, #9F2B48 0%, #DF6674 55%, #F2958D 100%)",
                borderBottom: "3.5px solid #7C1932",
                fontWeight: 800,
                boxShadow: "0 10px 22px -4px rgba(223, 102, 116, 0.55)",
                "&:hover": {
                  transform: "translateY(-3px) scale(1.03)",
                  boxShadow: "0 14px 28px -4px rgba(223, 102, 116, 0.72)",
                },
                transition: "all .22s ease",
              }}
            >
              رزرو نوبت
            </Button>

            <IconButton
              onClick={() => setOpen(true)}
              sx={{ display: { lg: "none" }, color: "primary.main" }}
              aria-label="باز کردن منو"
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

      <Drawer anchor="right" open={open} onClose={() => setOpen(false)} PaperProps={{ sx: { width: 300, p: 2 } }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6" fontWeight={800} color="primary">{texts.brand}</Typography>
          <IconButton onClick={() => setOpen(false)} aria-label="بستن منو">
            <Box component="span" sx={{ fontSize: 20, lineHeight: 1 }}>✕</Box>
          </IconButton>
        </Stack>
        <List sx={{ mb: 2 }}>
          <ListItem sx={{ borderRadius: 2, fontWeight: 800, color: "primary.main", mb: 0.5 }}>
            مراکز مشاوره رز
          </ListItem>
          <ListItem component="a" href="/academy" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🎓 آکادمی رز — دوره‌های آموزشی
          </ListItem>
          <ListItem component="a" href="/clinics" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, pr: 4, "&:hover": { bgcolor: "#faf0f3" } }}>
            🏥 کلینیک‌ها و شعب
          </ListItem>
          <ListItem component="a" href="/payment-rules" onClick={() => setOpen(false)}
            sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
            قوانین پرداخت و استرداد وجه
          </ListItem>
          {texts.nav.filter((n) => n.id !== "academy").map((n) => (
            <ListItem key={n.id} component="a" href={`/#${n.id}`} onClick={() => setOpen(false)}
              sx={{ borderRadius: 2, color: "text.primary", fontWeight: 600, mb: 0.5, "&:hover": { bgcolor: "#faf0f3" } }}>
              {n.label}
            </ListItem>
          ))}
        </List>
        <Stack spacing={1.2}>
          <Button href="/booking" variant="contained" fullWidth>رزرو نوبت</Button>
          <Button href="/panel/" variant="outlined" fullWidth sx={{ borderColor: "secondary.main", color: "secondary.main" }}>
            ورود به سامانه
          </Button>
        </Stack>
      </Drawer>
    </>
  );
}
