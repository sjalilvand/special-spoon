import {
  Alert, Box, Button, Card, CardContent, Collapse, Divider, Link, Stack, Tab, Tabs, TextField, Typography,
} from "@mui/material";
import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { errDetail } from "../api/client";
import { requestOtp } from "../api/auth";
import type { OtpRequestResponse } from "../api/auth";
import { useI18n } from "../i18n";
import Hero3DScene from "../components/ui3d/Hero3DScene";

// ورود یکپارچه (SSO) با رز هاب — Rose Hub
// فاز ۷۲: مقصد دکمهٔ SSO صفحهٔ ورود خودِ درگاه رز هاب است با next= مسیر launch؛
// رز هاب پس از ورود، خودش به /api/sso/launch برمی‌گردد و توکن را به رز سای
// می‌فرستد. مقصد قبلی (launch مستقیم) برای کاربرِ واردنشده در رز هاب 307 به
// localhost:8082 می‌داد که در مرورگر کاربر باز نمی‌شود — همان «SSO وارد
// برنامه نمی‌شود».
// فاز ۱۰۶-ب — اصلاح نشانی درگاه: درگاه واقعی رز هاب (اپ node) روی
// 130.185.73.157:8082 اجرا می‌شود؛ فاز ۱۰۴ مقصد را اشتباهی روی
// rosedoctor.ir:8082 برد که به درگاه نمی‌رسد. کلاینت تازهٔ کارفرما در رز هاب:
// rose-c9c785f7-178749 (با VITE_ROSE_HUB_PORTAL_URL / VITE_ROSE_HUB_LAUNCH_URL /
// VITE_ROSE_HUB_CLIENT_ID قابل بازنویسی). آدرس پایهٔ ثبت‌شدهٔ رز دکتر سمت رز هاب
// باید http://rosedoctor.ir بماند تا پرش نهایی پس از launch روی دامنه برگردد.
const ROSE_HUB_ENV = (import.meta as unknown as { env?: Record<string, string> }).env ?? {};
export const ROSE_HUB_PORTAL_URL = ROSE_HUB_ENV.VITE_ROSE_HUB_PORTAL_URL || "http://130.185.73.157:8082";
export const ROSE_HUB_CLIENT_ID = ROSE_HUB_ENV.VITE_ROSE_HUB_CLIENT_ID || "rose-c9c785f7-178749";
export const ROSE_HUB_LAUNCH_URL =
  ROSE_HUB_ENV.VITE_ROSE_HUB_LAUNCH_URL ||
  `${ROSE_HUB_PORTAL_URL}/login?next=%2Fapi%2Fsso%2Flaunch%3FclientId%3D${ROSE_HUB_CLIENT_ID}`;

type LoginMode = "password" | "otp";

export default function LoginPage() {
  const { login, loginOtp } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [mode, setMode] = useState<LoginMode>("password");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  // فاز ۶۴: ورود دو عاملی پیامکی
  const [mobile, setMobile] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpInfo, setOtpInfo] = useState<OtpRequestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [otpBusy, setOtpBusy] = useState(false);
  // فاز ۱۲۴ — بخش ورود سازمانی (SSO) به‌صورت بازشو جداست تا متقاضی به سمت آن نرود
  const [orgOpen, setOrgOpen] = useState(false);

  const afterLogin = (mustChange: boolean) => {
    if (mustChange) navigate("/change-password");
    else navigate("/");
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const me = await login(username.trim(), password);
      afterLogin(me.must_change_password);
    } catch (err) {
      setError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async () => {
    setError(null);
    setOtpBusy(true);
    try {
      const res = await requestOtp(mobile.trim());
      setOtpInfo(res);
      setOtpSent(true);
      setCode("");
    } catch (err) {
      setError(errDetail(err));
    } finally {
      setOtpBusy(false);
    }
  };

  const onOtpVerify = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setOtpBusy(true);
    try {
      const me = await loginOtp(mobile.trim(), code.trim());
      afterLogin(me.must_change_password);
    } catch (err) {
      setError(errDetail(err));
    } finally {
      setOtpBusy(false);
    }
  };

  return (
    <Box display="flex" justifyContent="center" alignItems="center" minHeight="100vh" bgcolor="grey.100" position="relative" overflow="hidden">
      {/* فاز ۱۲۳ — صحنهٔ سه‌بعدی خوش‌آمد (بند ۲.۱ سند بازطراحی): پشت کارت ورود، بدون تداخل */}
      <Hero3DScene />
      <Card
        sx={{
          minWidth: 380, mx: 2, position: "relative",
          background: "rgba(255,255,255,.85)", backdropFilter: "blur(16px)",
          boxShadow: "0 20px 40px -15px rgba(15, 118, 110, 0.15)",
          borderRadius: "20px",
        }}
      >
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h5" fontWeight={700} gutterBottom>
            رز دکتر
          </Typography>
          <Typography variant="body2" color="text.secondary" gutterBottom>
            {t("login.subtitle")}
          </Typography>
          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          <Tabs
            value={mode}
            onChange={(_, v: LoginMode) => { setMode(v); setError(null); }}
            variant="fullWidth"
            sx={{ mt: 2 }}
          >
            <Tab value="password" label={t("login.tabPassword")} />
            <Tab value="otp" label={t("login.tabOtp")} />
          </Tabs>

          {mode === "password" && (
            <form onSubmit={onSubmit}>
              <Stack spacing={2} mt={2}>
                <TextField
                  label={t("login.username")}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                  required
                />
                <TextField
                  label={t("login.password")}
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <Button type="submit" variant="contained" disabled={busy}>
                  {busy ? t("login.loading") : t("login.submit")}
                </Button>
              </Stack>
            </form>
          )}

          {mode === "otp" && (
            <form onSubmit={onOtpVerify}>
              <Stack spacing={2} mt={2}>
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  <TextField
                    label={t("login.mobile")}
                    placeholder="09121234567"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    slotProps={{ htmlInput: { dir: "ltr" } }}
                    required
                    fullWidth
                  />
                  <Button variant="outlined" onClick={sendCode} disabled={otpBusy || mobile.trim().length < 10} sx={{ mt: 0.5, whiteSpace: "nowrap" }}>
                    {t("login.sendCode")}
                  </Button>
                </Stack>
                {otpSent && otpInfo?.dev_code && (
                  <Alert severity="info">
                    تا اتصال درگاه پیامک، کد به‌صورت آزمایشی نمایش داده می‌شود:{" "}
                    <strong dir="ltr">{otpInfo.dev_code}</strong>
                    <Typography variant="caption" display="block" color="text.secondary">
                      اعتبار: {Math.round(otpInfo.expires_in / 60)} دقیقه
                    </Typography>
                  </Alert>
                )}
                {otpSent && (
                  <TextField
                    label={t("login.otpCode")}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    slotProps={{ htmlInput: { dir: "ltr", maxLength: 8 } }}
                    required
                    autoFocus
                  />
                )}
                <Button type="submit" variant="contained" disabled={otpBusy || !otpSent || code.trim().length < 4}>
                  {otpBusy ? t("login.verifying") : t("login.submitOtp")}
                </Button>
              </Stack>
            </form>
          )}

          {/* فاز ۱۲۴ — ورود سازمانی از مسیر اصلی جدا شد (درخواست کارفرما):
              متقاضیان با نام کاربری/رمز (یا کد پیامکی) مستقیم وارد می‌شوند و
              دکمهٔ بزرگ SSO جلوی چشمشان نیست؛ SSO فقط برای نقش‌های سازمانی است. */}
          <Divider sx={{ mt: 3 }}>
            <Typography variant="caption" color="text.secondary">متقاضی هستید؟ از فرم بالا استفاده کنید</Typography>
          </Divider>
          <Button
            size="small"
            color="inherit"
            sx={{ mt: 1.5, alignSelf: "center", fontSize: 12.5, color: "text.secondary" }}
            onClick={() => setOrgOpen((v) => !v)}
          >
            {orgOpen ? "بستن ورود سازمانی ▲" : "ورود سازمانی (مدیران سازمان / همکاران) ▼"}
          </Button>
          <Collapse in={orgOpen}>
            <Alert severity="info" sx={{ mt: 1.5, fontSize: 12.5 }}>
              کارکنان سازمان‌ها و مشاوران از همین بخش با حساب «رز هاب» وارد می‌شوند.
              متقاضیان گرامی: این دکمه برای شما نیست؛ با نام کاربری و رمز خود وارد شوید.
            </Alert>
            <Button
              variant="outlined"
              color="secondary"
              fullWidth
              sx={{ mt: 1.5 }}
              onClick={() => { window.location.href = ROSE_HUB_LAUNCH_URL; }}
            >
              ورود یکپارچه سازمانی با رز هاب (SSO)
            </Button>
          </Collapse>
          {orgOpen && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block", textAlign: "center" }}>
              درگاه رز هاب:{" "}
              <Link
                href={ROSE_HUB_PORTAL_URL}
                target="_blank"
                rel="noopener noreferrer"
                underline="hover"
                sx={{ direction: "ltr", display: "inline-block" }}
              >
                {ROSE_HUB_PORTAL_URL.replace(/^https?:\/\//, "")}
              </Link>
            </Typography>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
