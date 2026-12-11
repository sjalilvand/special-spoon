import './theme/roseBrandInjector.js';
import './theme/modern-ui.css';
import { CssBaseline, ThemeProvider } from "@mui/material";
import { createTheme } from "@mui/material/styles";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React, { useMemo } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import baseTheme from "./theme";
import { A11yProvider, THEME_PRESETS, useA11y } from "./accessibility";
import type { ThemePreset } from "./accessibility";
import { LangProvider, fontFamilyFor, useI18n } from "./i18n";
import "vazirmatn/Vazirmatn-font-face.css";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

// پس‌زمینهٔ هر تم رنگی (فاز ۱۲۶ — شخصی‌سازی)
const PRESET_BG: Record<ThemePreset, string> = {
  default: "#FFF7F5",
  rainbow: "#FDF7FF",
  mint: "#F0FDF9",
  ocean: "#F0F9FF",
  sunset: "#FFFBF0",
  lavender: "#FAF5FF",
};

/**
 * ریشهٔ پنل: زبان و توان‌خواهی بالاتر از تم است؛ تم MUI به‌صورت داینامیک
 * با پالت تم انتخابی، جهت (rtl/ltr) و فونت متناسب با زبان ساخته می‌شود.
 */
function Root() {
  const { lang, dir } = useI18n();
  const { settings } = useA11y();
  const preset = THEME_PRESETS.find((p) => p.id === settings.themePreset) ?? THEME_PRESETS[0];

  const muiTheme = useMemo(() => createTheme(baseTheme, {
    direction: dir,
    typography: { fontFamily: fontFamilyFor(lang) },
    palette: {
      primary: { main: preset.primary, contrastText: "#FFFFFF" },
      secondary: { main: preset.secondary, contrastText: "#FFFFFF" },
      background: { default: PRESET_BG[settings.themePreset], paper: "#FFFFFF" },
    },
  }), [lang, dir, preset.primary, preset.secondary, settings.themePreset]);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={import.meta.env.BASE_URL === "/" ? "/" : import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

// پنل در مسیر /panel سرو می‌شود؛ base هنگام build با --base=/panel/ تنظیم می‌شود
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LangProvider>
      <A11yProvider>
        <Root />
      </A11yProvider>
    </LangProvider>
  </React.StrictMode>
);

// تشخیص خودکار بنرهای دارای متن سفید در تمام صفحات و اعمال کلاس rose-hero-banner
if (typeof window !== "undefined") {
  const fixHeroContrast = () => {
    document.querySelectorAll(".MuiPaper-root, .MuiBox-root").forEach((el) => {
      if (el.closest(".MuiDrawer-paper") || el.closest(".MuiAppBar-root") || el.closest(".MuiButton-contained")) return;
      const cs = window.getComputedStyle(el);
      if (cs.color === "rgb(255, 255, 255)" && el.textContent && el.textContent.trim().length > 0) {
        const card = el.closest(".MuiPaper-root");
        if (card && !card.classList.contains("rose-hero-banner")) {
          card.classList.add("rose-hero-banner");
        }
      }
    });
  };
  const obs = new MutationObserver(() => requestAnimationFrame(fixHeroContrast));
  window.addEventListener("DOMContentLoaded", () => {
    fixHeroContrast();
    obs.observe(document.body, { childList: true, subtree: true });
  });
  setTimeout(fixHeroContrast, 300);
}
