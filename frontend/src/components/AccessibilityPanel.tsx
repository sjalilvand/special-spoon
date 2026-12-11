/**
 * فاز ۱۲۶ — پنل گرافیکی شخصی‌سازی و توان‌خواهی.
 * زبان رابط، اندازهٔ فونت، تم رنگی، کنتراست/انیمیشن/نشانگر/زیرخط/فاصلهٔ حروف
 * و متن‌خوان (TTS) — همه با ذخیرهٔ خودکار.
 */
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel,
  IconButton, ListItemText, MenuItem, Slider, Stack, Switch, Tooltip, Typography,
} from "@mui/material";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import VolumeUpRoundedIcon from "@mui/icons-material/VolumeUpRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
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
        <Typography variant="h6" fontWeight={900}>{t("a11y.title")}</Typography>
        <IconButton size="small" onClick={closePanel} aria-label={t("common.close")}>
          <CloseRoundedIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>

        {/* زبان رابط */}
        <Box>
          <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>{t("a11y.language")}</Typography>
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
            <Typography variant="subtitle2" fontWeight={800}>{t("a11y.fontSize")}</Typography>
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
          <Typography variant="body2" color="text.secondary">{t("a11y.fontSizeHint")}</Typography>
        </Box>
        <Divider />

        {/* تم رنگی */}
        <Box>
          <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>{t("a11y.theme")}</Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {THEME_PRESETS.map((p) => (
              <Tooltip key={p.id} title={t(`a11y.theme.${p.id}`)}>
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
            ["highContrast", "a11y.highContrast"],
            ["reduceMotion", "a11y.reduceMotion"],
            ["bigCursor", "a11y.bigCursor"],
            ["underlineLinks", "a11y.underlineLinks"],
            ["letterSpacing", "a11y.letterSpacing"],
            ["ttsEnabled", "a11y.tts"],
          ] as const).map(([key, labelKey]) => (
            <FormControlLabel
              key={key}
              control={<Switch checked={settings[key]} onChange={(e) => update({ [key]: e.target.checked })} />}
              label={<Typography variant="body2" fontWeight={700}>{t(labelKey)}</Typography>}
              sx={{ display: "flex", py: 0.4, m: 0 }}
            />
          ))}
          {settings.ttsEnabled && (
            <Box sx={{ mt: 1.5, pl: 1 }}>
              <Typography variant="caption" color="text.secondary" display="block">{t("a11y.ttsHint")}</Typography>
              <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 1 }}>
                <Typography variant="body2" fontWeight={700}>{t("a11y.ttsRate")}</Typography>
                <Slider value={settings.ttsRate} min={0.7} max={1.4} step={0.1}
                  onChange={(_, v) => update({ ttsRate: v as number })}
                  marks={[{ value: 0.7, label: "0.7×" }, { value: 1, label: "1×" }, { value: 1.4, label: "1.4×" }]}
                  sx={{ maxWidth: 240 }} />
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <Button size="small" startIcon={<VolumeUpRoundedIcon />} variant="outlined"
                  onClick={() => speak(t("a11y.fontSizeHint"))}>
                  {t("a11y.ttsTest")}
                </Button>
                <Button size="small" startIcon={<StopRoundedIcon />} variant="text" onClick={stopSpeak}>
                  {t("a11y.ttsStop")}
                </Button>
              </Stack>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions sx={{ justifyContent: "space-between", px: 3, py: 1.5 }}>
        <Typography variant="caption" color="text.secondary">{t("a11y.saved")}</Typography>
        <Button onClick={reset} color="error" variant="outlined" size="small" sx={{ borderRadius: "12px", fontWeight: 700 }}>
          {t("common.reset")}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// آیتم منوی هدر (برای استفادهٔ مجدد در Layout)
export function AccessibilityMenuItem({ onClick }: { onClick?: () => void }) {
  const { t } = useI18n();
  const { openPanel } = useA11y();
  return (
    <MenuItem onClick={() => { openPanel(); onClick?.(); }}>
      <ListItemText primary={t("header.accessibility")} primaryTypographyProps={{ fontWeight: 700 }} />
    </MenuItem>
  );
}
