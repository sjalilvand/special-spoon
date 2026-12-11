import "./styles/rose-home-3d.css";
import './styles/rose-header-modern.css';
import { CssBaseline, ThemeProvider } from "@mui/material";
import { createTheme } from "@mui/material/styles";
import React, { useMemo } from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import baseTheme from "./theme";
import { A11yProvider, THEME_PRESETS, useA11y } from "./accessibility";
import type { ThemePreset } from "./accessibility";
import { LangProvider, fontFamilyFor, useI18n } from "./i18n";
import "vazirmatn/Vazirmatn-font-face.css";
import "./index.css";

// پس‌زمینهٔ هر تم رنگی (فاز ۱۲۷ — شخصی‌سازی سایت)
const PRESET_BG: Record<ThemePreset, string> = {
  default: "#F8FAFC",
  rainbow: "#FDF7FF",
  mint: "#F0FDF9",
  ocean: "#F0F9FF",
  sunset: "#FFFBF0",
  lavender: "#FAF5FF",
};

/** ریشهٔ سایت: زبان و توان‌خواهی بالاتر از تم؛ تم MUI داینامیک ساخته می‌شود. */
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
      background: { default: PRESET_BG[settings.themePreset], paper: "#ffffff" },
    },
  }), [lang, dir, preset.primary, preset.secondary, settings.themePreset]);

  return (
    <ThemeProvider theme={muiTheme}>
      <CssBaseline />
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <LangProvider>
      <A11yProvider>
        <Root />
      </A11yProvider>
    </LangProvider>
  </React.StrictMode>
);


