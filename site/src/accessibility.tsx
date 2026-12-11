/**
 * فاز ۱۲۷ — شخصی‌سازی و توان‌خواهی سایت عمومی.
 *
 * قابلیت‌ها (هم‌سان با پنل):
 * - اندازهٔ فونت (۸۵٪ تا ۱۵۰٪)؛
 * - تم رنگی (پیش‌فرض رز، رنگین‌کمان، نعنایی، اقیانوسی، غروب، اسطوخودوسی)؛
 * - کنتراست بالا، کاهش انیمیشن، نشانگر بزرگ، زیرخط لینک‌ها، فاصلهٔ حروف؛
 * - متن‌خوان (Web Speech API): خوانش خودکار متن انتخاب‌شده با ماوس؛
 * تنظیم‌ها در localStorage (rosepsy.a11y) ماندگارند؛ پالت MUI در main.tsx
 * با همین تنظیم ساخته می‌شود.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { speechLang, useI18n } from "./i18n";

export type ThemePreset = "default" | "rainbow" | "mint" | "ocean" | "sunset" | "lavender";

export interface A11ySettings {
  fontScale: number;
  themePreset: ThemePreset;
  highContrast: boolean;
  reduceMotion: boolean;
  bigCursor: boolean;
  underlineLinks: boolean;
  letterSpacing: boolean;
  ttsEnabled: boolean;
  ttsRate: number;
}

export const DEFAULT_SETTINGS: A11ySettings = {
  fontScale: 1,
  themePreset: "default",
  highContrast: false,
  reduceMotion: false,
  bigCursor: false,
  underlineLinks: false,
  letterSpacing: false,
  ttsEnabled: false,
  ttsRate: 1,
};

export const THEME_PRESETS: { id: ThemePreset; primary: string; secondary: string; swatch: string[] }[] = [
  { id: "default", primary: "#BE185D", secondary: "#1E40AF", swatch: ["#BE185D", "#F472B6", "#1E40AF"] },
  { id: "rainbow", primary: "#7C3AED", secondary: "#EC4899", swatch: ["#7C3AED", "#EC4899", "#F59E0B"] },
  { id: "mint", primary: "#14B8A6", secondary: "#0F766E", swatch: ["#14B8A6", "#2DD4BF", "#0F766E"] },
  { id: "ocean", primary: "#0EA5E9", secondary: "#6366F1", swatch: ["#0EA5E9", "#38BDF8", "#6366F1"] },
  { id: "sunset", primary: "#F59E0B", secondary: "#EF4444", swatch: ["#F59E0B", "#FB923C", "#EF4444"] },
  { id: "lavender", primary: "#8B5CF6", secondary: "#C084FC", swatch: ["#8B5CF6", "#A78BFA", "#C084FC"] },
];

const STORAGE_KEY = "rosepsy.a11y";

interface A11yCtx {
  settings: A11ySettings;
  update: (patch: Partial<A11ySettings>) => void;
  reset: () => void;
  panelOpen: boolean;
  openPanel: () => void;
  closePanel: () => void;
  speak: (text: string) => void;
  stopSpeak: () => void;
}

const Ctx = createContext<A11yCtx | null>(null);

function load(): A11ySettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<A11ySettings>) };
  } catch { /* ignore */ }
  return { ...DEFAULT_SETTINGS };
}

const CURSOR_ARROW = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><path d="M6 2 L6 32 L14 25 L19 37 L25 34 L20 22 L30 22 Z" fill="#111" stroke="#fff" stroke-width="2"/></svg>`,
);
const CURSOR_POINTER = encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40"><path d="M12 4 C12 2 18 2 18 4 L18 20 L24 16 C28 13 33 16 32 20 L28 32 C27 35 24 37 20 37 L16 37 C10 37 8 33 6 28 L4 20 C3 15 8 13 10 16 L12 19 Z" fill="#111" stroke="#fff" stroke-width="2"/></svg>`,
);

const A11Y_CSS = `
html.a11y-contrast body { filter: contrast(1.18) saturate(1.12); }
html.a11y-contrast .MuiPaper-root { border: 1.5px solid rgba(0,0,0,.45) !important; }
html.a11y-reduce-motion *, html.a11y-reduce-motion *::before, html.a11y-reduce-motion *::after {
  animation-duration: .001s !important; animation-iteration-count: 1 !important;
  transition-duration: .001s !important; scroll-behavior: auto !important;
}
html.a11y-underline a, html.a11y-underline .MuiLink-root { text-decoration: underline !important; }
html.a11y-spacing { letter-spacing: .09em; }
html.a11y-spacing body { line-height: 1.85; }
html.a11y-big-cursor * { cursor: url("data:image/svg+xml,${CURSOR_ARROW}") 6 2, auto !important; }
html.a11y-big-cursor a, html.a11y-big-cursor button, html.a11y-big-cursor [role="button"] {
  cursor: url("data:image/svg+xml,${CURSOR_POINTER}") 12 4, pointer !important; }
`;

export function A11yProvider({ children }: { children: ReactNode }) {
  const { lang } = useI18n();
  const [settings, setSettings] = useState<A11ySettings>(load);
  const [panelOpen, setPanelOpen] = useState(false);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${Math.round(16 * settings.fontScale)}px`;
    root.classList.toggle("a11y-contrast", settings.highContrast);
    root.classList.toggle("a11y-reduce-motion", settings.reduceMotion);
    root.classList.toggle("a11y-big-cursor", settings.bigCursor);
    root.classList.toggle("a11y-underline", settings.underlineLinks);
    root.classList.toggle("a11y-spacing", settings.letterSpacing);
    let style = document.getElementById("rosepsy-a11y-style") as HTMLStyleElement | null;
    if (!style) {
      style = document.createElement("style");
      style.id = "rosepsy-a11y-style";
      document.head.appendChild(style);
    }
    style.textContent = A11Y_CSS;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)); } catch { /* ignore */ }
  }, [settings]);

  const update = useCallback((patch: Partial<A11ySettings>) => {
    setSettings((s) => ({ ...s, ...patch }));
  }, []);

  const reset = useCallback(() => setSettings({ ...DEFAULT_SETTINGS }), []);

  const stopSpeak = useCallback(() => {
    try { window.speechSynthesis?.cancel(); } catch { /* ignore */ }
  }, []);

  const speak = useCallback((text: string) => {
    if (!text?.trim()) return;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = speechLang(lang);
      u.rate = settings.ttsRate;
      synth.speak(u);
    } catch { /* ignore */ }
  }, [lang, settings.ttsRate]);

  useEffect(() => {
    if (!settings.ttsEnabled) return undefined;
    const onMouseUp = () => {
      const sel = window.getSelection()?.toString().trim();
      if (sel && sel.length > 1) speak(sel);
    };
    document.addEventListener("mouseup", onMouseUp);
    return () => document.removeEventListener("mouseup", onMouseUp);
  }, [settings.ttsEnabled, speak]);

  const value = useMemo<A11yCtx>(() => ({
    settings, update, reset,
    panelOpen,
    openPanel: () => setPanelOpen(true),
    closePanel: () => setPanelOpen(false),
    speak, stopSpeak,
  }), [settings, update, reset, panelOpen, speak, stopSpeak]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useA11y(): A11yCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useA11y must be used within A11yProvider");
  return v;
}
