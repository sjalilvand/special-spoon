import {
  Alert, Box, Button, Container, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import { FormEvent, useState } from "react";
import DatePicker from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
import { postConsultation } from "../api";
import { useI18n, useSiteTexts } from "../i18n";

const SOURCES_KEY = ["جست‌وجوی اینترنتی", "معرفی آشنایان", "شبکه‌های اجتماعی", "تابلو/محل", "سایر"];
  const SOURCES = SOURCES_KEY;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function safeJalaliToIso(d: any): string | undefined {
  if (!d || typeof d !== "object") return undefined;
  try {
    const y = Number(d.year);
    const m = Number(d.monthNumber ?? d.month?.number);
    const day = Number(d.day);
    if (!y || !m || !day || m < 1 || m > 12 || day < 1 || day > 31) return undefined;
    const dt = new Date(Date.UTC(y, m - 1, day));
    if (isNaN(dt.getTime())) return undefined;
    return dt.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

export default function ConsultForm() {
  const { t } = useI18n();
  const tx = useSiteTexts();
  const [fullName, setFullName] = useState("");
  const [mobile, setMobile] = useState("");
  const [topic, setTopic] = useState("");
  const [slot, setSlot] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [dateVal, setDateVal] = useState<any>(null);
  const [city, setCity] = useState("");
  const [source, setSource] = useState("");
  const [message, setMessage] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [trackingCode, setTrackingCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await postConsultation({
        full_name: fullName.trim(),
        mobile: mobile.trim(),
        topic,
        preferred_date: safeJalaliToIso(dateVal),
        preferred_slot: slot || undefined,
        city: city.trim() || undefined,
        referral_source: source || undefined,
        message: message.trim() || undefined,
        website: honeypot,
      });
      setDone(true);
      setTrackingCode(result.request_id ?? null);
    } catch (err) {
      setError((err as Error).message || t("خطا در ارسال"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ background: "linear-gradient(180deg,#fbf7f4 0%,#faf1f4 100%)", py: 8 }}>
      <Container id="consult">
        <Typography variant="h4" fontWeight={800} color="primary.main" textAlign="center">
          {tx.texts.consultTitle}
        </Typography>
        <Typography variant="body1" color="text.secondary" textAlign="center" mb={4}>
          {tx.texts.consultSub}
        </Typography>

        {done ? (
          <Paper sx={{ p: 4, maxWidth: 640, mx: "auto", textAlign: "center" }}>
            <Alert severity="success">
              {t("درخواست شما ثبت شد. کارشناسان پذیرش در اولین فرصت با شما تماس می‌گیرند.")}
              {trackingCode && (
                <Typography variant="body2" sx={{ mt: 1, fontWeight: 800 }}>
                  {t("کد رهگیری شما")}: {trackingCode}
                </Typography>
              )}
            </Alert>
          </Paper>
        ) : (
          <Paper sx={{ p: { xs: 2, md: 4 }, maxWidth: 680, mx: "auto" }}>
            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}
            <form onSubmit={submit}>
              <Stack spacing={2.5}>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5}>
                  <TextField
                    label={t("نام و نام خانوادگی *")}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    required
                    fullWidth
                  />
                  <TextField
                    label={t("شماره موبایل * (مثال: 09121234567)")}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    required
                    fullWidth
                  />
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5}>
                  <TextField
                    select
                    label={t("موضوع درخواست *")}
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    required
                    fullWidth
                  >
                    {tx.texts.topics.map((t) => (
                      <MenuItem key={t} value={t}>{t}</MenuItem>
                    ))}
                  </TextField>
                  <TextField select label={t("بازه زمانی ترجیحی")} value={slot} onChange={(e) => setSlot(e.target.value)} fullWidth>
                    {tx.texts.slots.map((s) => (
                      <MenuItem key={s} value={s}>{t(s)}</MenuItem>
                    ))}
                  </TextField>
                </Stack>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2.5}>
                  <TextField
                    label={t("شهر (اختیاری)")}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    fullWidth
                  />
                  <TextField select label={t("نحوه آشنایی با ما (اختیاری)")} value={source} onChange={(e) => setSource(e.target.value)} fullWidth>
                    <MenuItem value="">—</MenuItem>
                    {SOURCES.map((s) => (
                      <MenuItem key={s} value={s}>{t(s)}</MenuItem>
                    ))}
                  </TextField>
                </Stack>
                <Box>
                  <Typography variant="caption" color="text.secondary">
                    {t("تاریخ ترجیحی تماس (تقویم شمسی)")}
                  </Typography>
                  <DatePicker
                    value={dateVal}
                    onChange={(d) => setDateVal(d)}
                    calendar={persian}
                    locale={persian_fa}
                    containerStyle={{ width: "100%" }}
                    placeholder={t("انتخاب تاریخ (کلیک = تقویم شمسی)")}
                  />
                </Box>
                <TextField
                  label={t("توضیح کوتاه (اختیاری)")}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  multiline
                  minRows={3}
                  fullWidth
                />
                {/* ضدربات: کاربر واقعی این فیلد را نمی‌بیند */}
                <TextField
                  label={t("وب‌سایت")}
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  sx={{ display: "none" }}
                />
                <Button type="submit" variant="contained" size="large" disabled={busy}>
                  {busy ? t("در حال ارسال…") : t("ارسال درخواست مشاوره")}
                </Button>
              </Stack>
            </form>
          </Paper>
        )}
      </Container>
    </Box>
  );
}
