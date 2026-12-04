import { createTheme } from "@mui/material/styles";

// پالت «رز دکتر» — فاز ۱۰۲: هم‌راستاسازی کامل با سند بازطراحی UI/UX (جدول توکن‌های رنگ)
// rose-primary #BE185D (AA 5.8:1) | rose-deep #831843 (AAA 9.4:1) | clinical-blue #1E40AF (AAA 7.6:1)
// bg-base #F8FAFC | text-main #0F172A (AAA) | text-muted #64748B (AA) | border-subtle #E2E8F0
// success #059669 (AA) | critical #B91C1C (AA) — انحای حرکتی: cubic-bezier(0.16,1,0.3,1) سند
const theme = createTheme({
  direction: "rtl",
  typography: {
    fontFamily: '"Vazirmatn", Tahoma, sans-serif',
    h2: { fontWeight: 800, lineHeight: 1.15 },
    h3: { fontWeight: 800, lineHeight: 1.25 },
    h4: { fontWeight: 800, lineHeight: 1.3 },
    body1: { lineHeight: 1.45 },
    body2: { lineHeight: 1.45 },
    button: { textTransform: "none" as const },
  },
  palette: {
    primary: { main: "#BE185D", dark: "#831843", light: "#F472B6" },
    secondary: { main: "#1E40AF", light: "#3B5BD9" },
    background: { default: "#F8FAFC", paper: "#ffffff" },
    text: { primary: "#0F172A", secondary: "#64748B" },
    divider: "#E2E8F0",
    success: { main: "#059669" },
    error: { main: "#B91C1C" },
  },
  shape: { borderRadius: 16 },
  // توکن‌های حرکت سند: instant=100 / fast=180 / medium=260 / deliberate=350
  transitions: {
    duration: { shortest: 100, shorter: 180, short: 260, standard: 260, complex: 350 },
    easing: {
      easeInOut: "cubic-bezier(0.16, 1, 0.3, 1)",
      easeOut: "cubic-bezier(0.16, 1, 0.3, 1)",
      easeIn: "cubic-bezier(0.16, 1, 0.3, 1)",
      sharp: "cubic-bezier(0.16, 1, 0.3, 1)",
    },
  },
  components: {
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 99, fontWeight: 700, boxShadow: "none" },
        containedPrimary: {
          background: "linear-gradient(135deg,#BE185D 0%,#831843 100%)",
          "&:hover": { background: "linear-gradient(135deg,#A61452 0%,#7A163C 100%)", boxShadow: "0 10px 24px rgba(190,24,93,.28)" },
        },
      },
    },
    MuiPaper: { styleOverrides: { root: { backgroundImage: "none" } } },
    MuiCard: { styleOverrides: { root: { borderRadius: 18 } } },
  },
});

export default theme;
