import './theme/roseBrandInjector.js';
import './theme/modern-ui.css';
import { CssBaseline, ThemeProvider } from "@mui/material";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./auth/AuthContext";
import theme from "./theme";
import "vazirmatn/Vazirmatn-font-face.css";
import "./index.css";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

// پنل در مسیر /panel سرو می‌شود؛ base هنگام build با --base=/panel/ تنظیم می‌شود
const base = import.meta.env.BASE_URL;

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <QueryClientProvider client={queryClient}>
        <BrowserRouter basename={base === "/" ? "/" : base.replace(/\/$/, "")}>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </QueryClientProvider>
    </ThemeProvider>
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
