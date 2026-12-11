/**
 * فاز ۱۲۷ — پنل گرافیکی شخصی‌سازی و توان‌خواهی سایت عمومی.
 * زبان رابط، اندازهٔ فونت، تم رنگی، کنتراست/انیمیشن/نشانگر/زیرخط/فاصلهٔ حروف
 * و متن‌خوان (TTS) — همه با ذخیرهٔ خودکار. برچسب‌ها با t() چندزبانه‌اند.
 */
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel,
  IconButton, Slider, Stack, Switch, Tooltip, Typography,
} from "@mui/material";
import { LANGS, useI18n } from "../i18n";
import { THEME_PRESETS, useA11y } from "../accessibility";
import type { ThemePreset } from "../accessibility";

const FONT_MIN = 0.85;
const FONT_MAX = 1.5;

export default function AccessibilityPanel() {
  const { t, lang, setLang } = useI18n();
  const { settings, update, reset, panelOpen, closePanel, speak, stopSpeak } = useA11y();

  return (
    <Dialog open={panelOpen} onClose={closePanel} maxWidth="sm" fullWidth
      slotProps={{ paper: { sx: { borderRadius: "20px", bgcolor: "rgba(255,255,255,.97)", backdropFilter: "blur(14px)" } } }}>
      <DialogTitle sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", pb: 1 }}>
        <Typography variant="h6" fontWeight={900}>{t("شخصی‌سازی و توان‌خواهی")}</Typography>
        <IconButton size="small" onClick={closePanel} aria-label={t("بستن منو")}>
          <Box component="span" sx={{ fontSize: 18, lineHeight: 1 }}>✕</Box>
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>

        {/* زبان رابط */}
        <Box>
          <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>{t("زبان رابط کاربری")}</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {LANGS.map((l) => (
              <Button key={l.code} size="small" variant={lang === l.code ? "contained" : "outlined"}
                onClick={() => setLang(l.code)} sx={{ borderRadius: "12px", fontWeight: 700, minWidth: 92 }}>
                {l.label}
              </Button>
            ))}
          </Stack>
        </Box>
        <Divider />

        {/* اندازهٔ فونت */}
        <Box>
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Typography variant="subtitle2" fontWeight={800}>{t("اندازهٔ فونت")}</Typography>
            <Typography variant="caption" color="text.secondary" dir="ltr">
              {Math.round(settings.fontScale * 100)}%
            </Typography>
          </Stack>
          <Slider
            value={settings.fontScale}
            min={FONT_MIN} max={FONT_MAX} step={0.05}
            onChange={(_, v) => update({ fontScale: v as number })}
            marks={[
              { value: 0.85, label: "85%" }, { value: 1, label: "100%" },
              { value: 1.25, label: "125%" }, { value: 1.5, label: "150%" },
            ]}
            valueLabelDisplay="auto"
          />
          <Typography variant="body2" color="text.secondary">{t("پیش‌نمایش متن با اندازهٔ انتخابی")}</Typography>
        </Box>
        <Divider />

        {/* تم رنگی */}
        <Box>
          <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>{t("تم رنگی")}</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {THEME_PRESETS.map((p) => (
              <Tooltip key={p.id} title={t(`تم ${p.id === "default" ? "پیش‌فرض" : p.id === "rainbow" ? "رنگین‌کمان" : p.id === "mint" ? "نعنایی" : p.id === "ocean" ? "اقیانوسی" : p.id === "sunset" ? "غروب" : "اسطوخودوسی"}`)}>
                <Button
                  onClick={() => update({ themePreset: p.id as ThemePreset })}
                  variant={settings.themePreset === p.id ? "contained" : "outlined"}
                  sx={{
                    borderRadius: "14px", px: 1.5, py: 0.75, minWidth: 0, fontWeight: 700,
                    outline: settings.themePreset === p.id ? `2px solid ${p.primary}` : "none",
                  }}
                >
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    {p.swatch.map((c) => (
                      <Box key={c} sx={{ width: 14, height: 14, borderRadius: "50%", bgcolor: c, border: "1px solid rgba(0,0,0,.12)" }} />
                    ))}
                  </Stack>
                </Button>
              </Tooltip>
            ))}
          </Stack>
        </Box>
        <Divider />

        {/* کلیدهای توان‌خواهی */}
        <Box>
          {([
            ["highContrast", "کنتراست بالا"],
            ["reduceMotion", "کاهش انیمیشن‌ها"],
            ["bigCursor", "نشانگر بزرگ"],
            ["underlineLinks", "زیرخط لینک‌ها"],
            ["letterSpacing", "فاصلهٔ حروف بیشتر"],
            ["ttsEnabled", "متن‌خوان (خواندن متن)"],
          ] as const).map(([key, label]) => (
            <FormControlLabel
              key={key}
              control={<Switch checked={settings[key]} onChange={(e) => update({ [key]: e.target.checked })} />}
              label={<Typography variant="body2" fontWeight={700}>{t(label)}</Typography>}
              sx={{ display: "flex", py: 0.4, m: 0 }}
            />
          ))}
          {settings.ttsEnabled && (
            <Box sx={{ mt: 1.5, pl: 1 }}>
              <Typography variant="caption" color="text.secondary" display="block">
                {t("با فعال بودن، انتخاب متن با ماوس بلافاصله خوانده می‌شود")}
              </Typography>
              <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 1 }}>
                <Typography variant="body2" fontWeight={700}>{t("سرعت خوانش")}</Typography>
                <Slider value={settings.ttsRate} min={0.7} max={1.4} step={0.1}
                  onChange={(_, v) => update({ ttsRate: v as number })}
                  marks={[{ value: 0.7, label: "0.7×" }, { value: 1, label: "1×" }, { value: 1.4, label: "1.4×" }]}
                  sx={{ maxWidth: 240 }} />
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button size="small" variant="outlined" onClick={() => speak(t("همین امروز اولین قدم را بردارید"))}>
                  {t("تست خوانش")}
                </Button>
                <Button size="small" variant="text" onClick={stopSpeak}>{t("توقف")}</Button>
              </Stack>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "space-between", px: 3, py: 1.5 }}>
        <Typography variant="caption" color="text.secondary">{t("تنظیمات به‌صورت خودکار ذخیره می‌شود")}</Typography>
        <Button onClick={reset} color="error" variant="outlined" size="small" sx={{ borderRadius: "12px", fontWeight: 700 }}>
          {t("بازنشانی")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
