import { createTheme } from "@mui/material/styles";

// فاز ۱۲۳ — سیستم طراحی «آرامش‌بخش روان‌شناختی» سند بازطراحی UI/UX:
// توکن‌های دو حالت روز/شب برای کامپوننت‌های ui3d (کارت شیشه‌ای، سایهٔ سه‌بعدی، عمق فضایی)
export const calmTokens = {
  primary: { light: "#0F766E", dark: "#2DD4BF" },      // سبز کله‌غازی آرام / فیروزه‌ای ملایم
  secondary: { light: "#4F46E5", dark: "#818CF8" },    // نیلی روان‌شناختی / بنفش روشن
  glass: {
    light: "rgba(255, 255, 255, 0.78)",
    dark: "rgba(15, 23, 42, 0.75)",
  },
  glassBlur: "blur(16px)",
  elevation: {
    light: "0 20px 40px -15px rgba(15, 118, 110, 0.15)",
    dark: "0 20px 40px -15px rgba(0, 0, 0, 0.5)",
  },
  radiusCard: 20,
  radiusButton: 12,
} as const;

// پالت رزی — هماهنگ با سایت عمومی (فاز ۱۶) — فاز ۴۷: عمق‌بخشی UI فرم‌ها
// فاز ۱۲۳ — تغییر پالت طبق سند بازطراحی: primary سبز کله‌غازی، secondary نیلی
const theme = createTheme({
  direction: "rtl",
  typography: {
    fontFamily: '"Vazirmatn", Tahoma, sans-serif',
    button: { textTransform: "none" },
    h6: { fontWeight: 800 },
  },
  palette: {
    // فاز ۱۰۲ — هم‌راستاسازی با سند بازطراحی UI/UX: rose #BE185D/#831843، آبی بالینی #1E40AF،
    // بستر #F8FAFC، متن #0F172A/#64748B، حاشیه #E2E8F0، موفقیت #059669، بحرانی #B91C1C
    // فاز ۱۲۳ — پالت آرامش‌بخش سند (بند ۴): سبز کله‌غازی + نیلی؛ بستر و متن بدون تغییر
    primary: { main: "#0F766E", dark: "#115E59", light: "#14B8A6" },
    secondary: { main: "#4F46E5", dark: "#3730A3", light: "#818CF8" },
    background: { default: "#F8FAFC", paper: "#ffffff" },
    text: { primary: "#0F172A", secondary: "#64748B" },
    divider: "#E2E8F0",
    success: { main: "#059669" },
    error: { main: "#B91C1C" },
    info: { main: "#1E40AF" },
  },
  shape: { borderRadius: calmTokens.radiusButton },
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
      styleOverrides: { root: { borderRadius: 99, fontWeight: 700 } },
    },
    MuiAppBar: {
      styleOverrides: { root: { background: "linear-gradient(135deg,#0F766E 0%,#115E59 100%)" } },
    },
    // فاز ۴۷ - فرم‌ها: فیلدهای هم‌اندازه، پس‌زمینه روشن و فوکوس واضح
    MuiTextField: {
      defaultProps: { size: "small" },
      styleOverrides: {
        root: {
          "& .MuiOutlinedInput-root": {
            backgroundColor: "#fff",
            "& fieldset": { borderColor: "#E2E8F0" },
            "&:hover fieldset": { borderColor: "#94A3B8" },
            "&.Mui-focused fieldset": { borderWidth: 1.5 },
          },
        },
      },
    },
    MuiInputLabel: {
      styleOverrides: { root: { fontSize: 14 } },
    },
    MuiFormHelperText: {
      styleOverrides: { root: { fontSize: 12, mx: 0 } },
    },
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none" },
        outlined: { borderColor: "#ece2e4" },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          fontWeight: 800, fontSize: 13,
          backgroundColor: "#faf3f4", color: "#5d3a41",
          whiteSpace: "nowrap",
        },
        root: { fontSize: 13 },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          fontWeight: 800, fontSize: 17,
          borderBottom: "1px solid #f0e4e6", pb: 1.5,
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: { root: { borderTop: "1px solid #f0e4e6", py: 1.5 } },
    },
    MuiTooltip: {
      defaultProps: { arrow: true },
    },
    MuiChip: {
      styleOverrides: { root: { fontWeight: 600 } },
    },
    MuiAlert: {
      styleOverrides: { root: { fontSize: 13.5, borderRadius: 10 } },
    },
  },
});

export default theme;
