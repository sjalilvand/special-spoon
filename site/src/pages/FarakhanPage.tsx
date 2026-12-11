// فاز ۸۸ - صفحهٔ عمومی «فراخوان همکاری» (پورت کامل فرم مرجع Samaneh-IT-rose/farakhan)
//
// لینک مستقیم این صفحه: /farakhan (قابل انتشار در گروه‌ها و سامانه‌های دیگر؛
// بدون نیاز به ورود). پیش از ذخیره، کپچای محاسبهٔ دو عدد تک‌مصرف چک می‌شود و
// همهٔ اعتبارسنجی‌ها (کد ملی، تاریخ شمسی، موبایل/ثابت، کدپستی، شرط‌ها) هم در
// مرورگر (سبک) و هم سرور (کامل، هم‌ارز فرم مرجع) انجام می‌شود. پاسخ موفق یک
// کد پیگیری بدون دادهٔ شخصی برمی‌گرداند.
import {
  Alert, Box, Button, Card, CardContent, Checkbox, CircularProgress, Container,
  Divider, FormControl, FormControlLabel, FormHelperText, Grid, IconButton,
  InputLabel, LinearProgress, MenuItem, Paper, Select, Stack, Switch, TextField,
  Typography,
} from "@mui/material";
import { useI18n } from "../i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { applySeo } from "../seo";
import {
  FarakhanServerError, fetchFarakhanCaptcha, fetchFarakhanCounties, fetchFarakhanMeta,
  fetchFarakhanProvinces, FarakhanValidationError,
  submitFarakhan, checkFarakhanNationalCode,
} from "../api";
import type {
  FarakhanCaptcha, FarakhanFileField, FarakhanLocationOption, FarakhanMeta,
} from "../api";
import {
  FARAKHAN_MAX_AGE, FARAKHAN_MIN_AGE, birthDateCalendarBounds, completedAgeFromJalali,
  isValidNationalCode, normalizeFaDigits,
} from "../utils/farakhanRules";
import JalaliDatePicker from "../components/JalaliDatePicker";
import Footer from "../components/Footer";
import Header from "../components/Header";

/** آیکون بازخوانی — SVG داخلی (سایت عمداً وابسته به @mui/icons-material ندارد) */
function RefreshIcon() {
  return (
    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 20, height: 20, display: "block" }} aria-hidden>
      <path
        d="M17.65 6.35A7.96 7.96 0 0012 4a8 8 0 108 8h-2a6 6 0 11-1.76-4.24L13 11h7V4l-2.35 2.35z"
        fill="currentColor"
      />
    </Box>
  );
}

/** آیکون پاک‌کردن انتخاب فایل — SVG داخلی */
function ClearIcon() {
  return (
    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 18, height: 18, display: "block" }} aria-hidden>
      <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" fill="currentColor" />
    </Box>
  );
}

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  national_code: "",
  gender: "",
  birth_date: "",
  military_status: "",
  education_degree: "",
  education_field: "",
  license_status: "",
  license_number: "",
  license_description: "",
  center_ownership: "",
  province_id: "",
  county_name: "",
  phone: "",
  mobile_number: "",
  postal_code: "",
  address: "",
  individual_rooms: 0,
  group_rooms: 0,
  child_rooms: 0,
  counselors_count: 0,
  has_waiting_space: false,
  accepts_company_pattern: false,
  has_accessibility: false,
  terms_accepted: false,
  captcha_answer: "",
};

type FormState = typeof EMPTY_FORM;

function faNum(n: number): string {
  return n.toLocaleString("fa-IR");
}

/** فاز ۹۷ — نمایش حجم: زیر ۱ مگابایت با «کیلوبایت» (سقف فعلی هر فایل ۵۰۰ کیلوبایت است) */
function faSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${faNum(Math.round(bytes / 1024))} کیلوبایت`;
  return `${faNum(Math.round((bytes / (1024 * 1024)) * 10) / 10)} مگابایت`;
}

/** فاز ۹۷ — مرتب‌سازی الفبای فارسی با Intl.Collator (مستقل از ترتیب سرور/دیتابیس) */
const faCollator = new Intl.Collator("fa");
function sortFaNames(items: FarakhanLocationOption[]): FarakhanLocationOption[] {
  return [...items].sort((a, b) => faCollator.compare(a.name, b.name));
}

const SESSION_KEY = "farakhan_session_v1";

/** نشست ذخیره‌شدهٔ فرم در این تب — تا بازشدن تازهٔ لینک، مهلت از اولین ورود حساب می‌شود */
function readSavedSession(): { sid: string; deadline: number } | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { sid?: unknown; deadline?: unknown };
    if (typeof parsed.sid !== "string" || typeof parsed.deadline !== "number") return null;
    if (parsed.deadline <= Date.now()) return null;
    return { sid: parsed.sid, deadline: parsed.deadline };
  } catch {
    return null;
  }
}

function clearSavedSession(): void {
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* private mode — بی‌اهمیت */ }
}

/** ساعت شمارش معکوس با ارقام فارسی: ۰۱:۲۳:۴۵ */
function faClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const two = (x: number) => String(x).padStart(2, "0");
  const text = `${two(Math.floor(s / 3600))}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}`;
  return text.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
}

/** آیکون ساعت‌شیشه‌ای — SVG داخلی */
function TimerIcon() {
  return (
    <Box component="svg" viewBox="0 0 24 24" sx={{ width: 22, height: 22, display: "block", mt: 0.25 }} aria-hidden>
      <path
        d="M6 2v6h.01L6 8.01 10 12l-4 4 .01.01H6V22h12v-5.99h-.01L18 16l-4-4 4-3.99-.01-.01H18V2H6zm10 14.5V20H8v-3.5l4-4 4 4zm-4-5l-4-4V4h8v3.5l-4 4z"
        fill="currentColor"
      />
    </Box>
  );
}

function SectionCard({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <Card elevation={0} sx={{ border: "1px solid #f3dce2", borderRadius: 4, overflow: "hidden" }}>
      <Box sx={{ background: "linear-gradient(90deg,#fdf3f5,#fbf7f4)", px: { xs: 2, md: 3 }, py: 1.5 }}>
        <Typography variant="subtitle1" fontWeight={800} color="primary.main">{title}</Typography>
        {subtitle && (
          <Typography variant="caption" color="text.secondary">{subtitle}</Typography>
        )}
      </Box>
      <CardContent sx={{ p: { xs: 2, md: 3 } }}>{children}</CardContent>
    </Card>
  );
}

/* فاز ۹۷ — جدول عمومی «افراد ثبت‌نام‌شدهٔ فراخوان» از صفحهٔ عمومی حذف شد؛
 * خواست صاحب سامانه: فهرست ثبت‌نام‌ها فقط در پنل /panel/farakhan دیده می‌شود. */

function FilePicker({
  field, meta, file, onPick,
}: {
  field: FarakhanFileField;
  meta: FarakhanMeta;
  file: File | null;
  onPick: (key: string, file: File | null) => void;
}) {
  const { t } = useI18n();
  const inputRef = useRef<HTMLInputElement>(null);
  const tooBig = file != null && file.size > meta.max_file_size_bytes;
  const badExt = file != null && !meta.allowed_extensions.includes(file.name.split(".").pop()?.toLowerCase() || "");
  const error = tooBig || badExt;
  // فاز ۹۷ — پیش‌نمایش بندانگشتی فایل انتخاب‌شده: تصویر با URL موقت، PDF با برچسب
  const isPdf = !!file && (file.type === "application/pdf" || (file.name.split(".").pop() || "").toLowerCase() === "pdf");
  const [thumbUrl, setThumbUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setThumbUrl(null);
      return undefined;
    }
    const ext = (file.name.split(".").pop() || "").toLowerCase();
    if (file.type.startsWith("image/") || ext === "jpg" || ext === "jpeg" || ext === "png") {
      const url = URL.createObjectURL(file);
      setThumbUrl(url);
      return () => URL.revokeObjectURL(url);
    }
    setThumbUrl(null);
    return undefined;
  }, [file]);
  return (
    <Box>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={meta.allowed_extensions.map((e) => `.${e}`).join(",")}
        onChange={(e) => onPick(field.key, e.target.files?.[0] ?? null)}
      />
      <Stack direction="row" spacing={1} alignItems="center" justifyContent="space-between">
        <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
          <Button variant="outlined" size="small" onClick={() => inputRef.current?.click()}>
            {t("انتخاب فایل")}
          </Button>
          <Typography variant="body2" sx={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }} noWrap>
            {field.label}
            {field.required && <Box component="span" sx={{ color: "primary.main" }}> *</Box>}
          </Typography>
        </Stack>
        {file && (
          <Stack direction="row" spacing={0.5} alignItems="center">
            {thumbUrl ? (
              <Box
                component="img"
                src={thumbUrl}
                alt={`${t("پیش‌نمایش")} ${field.label}`}
                sx={{ width: 44, height: 44, objectFit: "cover", borderRadius: 1.5, border: "1px solid #f3dce2", flexShrink: 0 }}
              />
            ) : isPdf ? (
              <Box
                sx={{
                  width: 44, height: 44, borderRadius: 1.5, flexShrink: 0,
                  border: "1px solid #f3dce2", bgcolor: "#fdf3f5",
                  display: "grid", placeItems: "center",
                }}
                aria-hidden
              >
                <Typography variant="caption" fontWeight={800} color="primary.main">PDF</Typography>
              </Box>
            ) : null}
            <Typography variant="caption" color={error ? "error" : "text.secondary"} noWrap sx={{ maxWidth: 140 }}>
              {file.name} ({faSize(file.size)})
            </Typography>
            <IconButton size="small" aria-label={`${t("حذف فایل")} ${field.label}`} onClick={() => {
              if (inputRef.current) inputRef.current.value = "";
              onPick(field.key, null);
            }}>
              <ClearIcon />
            </IconButton>
          </Stack>
        )}
      </Stack>
      {tooBig && <FormHelperText error>{t("حجم فایل بیش از")} {faSize(meta.max_file_size_bytes)} {t("است؛ فایل کوچک‌تری انتخاب کنید.")}</FormHelperText>}
      {badExt && <FormHelperText error>{t("تنها PDF/JPG/JPEG/PNG مجاز است.")}</FormHelperText>}
    </Box>
  );
}

export default function FarakhanPage() {
  const { t } = useI18n();
  // فاز ۱۰۱ — سئو: صفحهٔ عمومی فراخوان همکاری (بند WEB-04)
  useEffect(() => {
    applySeo({
      title: t("فراخوان همکاری مشاوران | رز دکتر"),
      description:
        t("فرم ثبت‌نام همکاری با کلینیک‌های رز دکتر برای مشاوران و روان‌شناسان؛ بدون نیاز به ورود، با اعتبارسنجی کامل مدارک."),
      path: "/farakhan",
    });
  }, []);
  const [meta, setMeta] = useState<FarakhanMeta | null>(null);
  const [provinces, setProvinces] = useState<FarakhanLocationOption[]>([]);
  const [counties, setCounties] = useState<FarakhanLocationOption[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [captcha, setCaptcha] = useState<FarakhanCaptcha | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [trackingCode, setTrackingCode] = useState("");
  // فاز ۹۷ — ثبت دو مرحله‌ای: «ذخیره» → صفحهٔ بازبینی با تاییدیه → «ذخیرهٔ نهایی»
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [progress, setProgress] = useState(0);
  // فاز ۸۹ - نشست یک‌ساعتهٔ فرم + شمارش معکوس ثانیه‌ای
  const [sessionId, setSessionId] = useState("");
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [expired, setExpired] = useState(false);
  // فاز ۹۳ — بازخورد زندهٔ کد ملی/تاریخ تولد زیر فیلد (قبل از submit) + نشان تکراری بودن
  const [liveErrors, setLiveErrors] = useState<Record<string, string>>({});
  const [ncDuplicate, setNcDuplicate] = useState(false);
  const [ncChecking, setNcChecking] = useState(false);

  const setLiveError = (label: string, message: string | null) => {
    setLiveErrors((prev) => {
      const next = { ...prev };
      if (message) next[label] = message;
      else delete next[label];
      return next;
    });
  };

  const loadCaptcha = useCallback(() => {
    setCaptcha(null);
    fetchFarakhanCaptcha()
      .then(setCaptcha)
      .catch(() => setErrorText(t("دریافت کپچا ناموفق بود؛ صفحه را دوباره باز کنید.")));
  }, []);

  useEffect(() => {
    // فاز ۸۹ - اگر این تب قبلاً لینک را باز کرده، همان مهلت ادامه می‌یابد؛
    // در غیر این صورت نشست تازه از meta صادر و در sessionStorage ثبت می‌شود.
    const saved = readSavedSession();
    if (saved) {
      setSessionId(saved.sid);
      setDeadline(saved.deadline);
    }
    fetchFarakhanMeta().then((m) => {
      setMeta(m);
      if (!saved && m.session_id) {
        const dl = Date.now() + Math.max(60, m.session_ttl_seconds || 3600) * 1000;
        setSessionId(m.session_id);
        setDeadline(dl);
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sid: m.session_id, deadline: dl })); } catch { /* بی‌اهمیت */ }
      }
    }).catch(() => setErrorText(t("دریافت اطلاعات فرم ناموفق بود.")));    fetchFarakhanProvinces()
      .then((items) => setProvinces(sortFaNames(items)))
      .catch(() => undefined);
    loadCaptcha();
  }, [loadCaptcha]);

  // فاز ۸۹ - شمارش معکوس ثانیه‌ای تا انقضای مهلت
  useEffect(() => {
    if (deadline == null) return undefined;
    const tick = () => {
      const rem = Math.max(0, Math.floor((deadline - Date.now()) / 1000));
      setRemaining(rem);
      if (rem <= 0) {
        setExpired(true);
        clearSavedSession();
      }
    };
    tick();
    const t = window.setInterval(tick, 1000);
    return () => window.clearInterval(t);
  }, [deadline]);

  // شهرستان‌ها به‌ازای استان انتخاب‌شده
  useEffect(() => {
    if (!form.province_id) {
      setCounties([]);
      return;
    }
    fetchFarakhanCounties(Number(form.province_id))
      .then((items) => setCounties(sortFaNames(items)))
      .catch(() => setCounties([]));
  }, [form.province_id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const isMale = form.gender === "male";
  const selectedProvinceName = useMemo(
    () => provinces.find((p) => String(p.id) === String(form.province_id))?.name ?? "",
    [provinces, form.province_id],
  );

  // فاز ۹۳ — قواعد سن از سرور (meta) با مقادیر پیش‌فرض همان مقادیر سرور
  const minAge = meta?.rules?.min_age ?? FARAKHAN_MIN_AGE;
  const maxAge = meta?.rules?.max_age ?? FARAKHAN_MAX_AGE;
  // کف/سقف تقویم تولد: فقط بازهٔ مجاز سن ۱۸ تا ۸۰ سال قابل انتخاب است
  const birthBounds = useMemo(() => birthDateCalendarBounds(minAge, maxAge), [minAge, maxAge]);

  // فاز ۹۳ — بازخورد زندهٔ کد ملی هنگام خروج از فیلد: الگوریتم + تکراری بودن (endpoint عمومی)
  const onNationalCodeBlur = async () => {
    const raw = form.national_code.trim();
    if (!raw) {
      setNcDuplicate(false);
      setLiveError("کد ملی", null);
      return;
    }
    if (!/^\d{10}$/.test(normalizeFaDigits(raw))) return; // پیام تعداد رقم را clientValidate می‌دهد
    if (!isValidNationalCode(raw)) {
      setNcDuplicate(false);
      setLiveError("کد ملی", t("کد ملی واردشده معتبر نیست (رقم کنترل الگوریتم کد ملی رعایت نشده است)."));
      return;
    }
    setNcChecking(true);
    try {
      const res = await checkFarakhanNationalCode(normalizeFaDigits(raw));
      if (res.duplicate) {
        setNcDuplicate(true);
        setLiveError("کد ملی", t("این کد ملی قبلاً در فراخوان همکاری ثبت شده است و ثبت تکراری امکان‌پذیر نیست."));
      } else {
        setNcDuplicate(false);
        setLiveError("کد ملی", null);
      }
    } finally {
      setNcChecking(false);
    }
  };

  const clientValidate = (): string => {
    if (expired) return t("مهلت یک‌ساعتهٔ تکمیل فرم منقضی شده است؛ لطفاً فرم را از ابتدا شروع کنید.");
    if (!form.first_name.trim()) return t("نام را وارد کنید.");
    if (!form.last_name.trim()) return t("نام خانوادگی را وارد کنید.");
    if (!/^\d{10}$/.test(normalizeFaDigits(form.national_code.trim()))) return t("کد ملی باید ۱۰ رقم باشد.");
    // فاز ۹۳ — الگوریتم کد ملی (جمع وزنی/رقم کنترل) پیش از ارسال به سرور
    if (!isValidNationalCode(form.national_code)) return t("کد ملی واردشده معتبر نیست (رقم کنترل الگوریتم کد ملی رعایت نشده است).");
    // فاز ۹۳ — نشان تکراری بودن کد ملی (وارسی زندهٔ endpoint عمومی)
    if (ncDuplicate) return t("این کد ملی قبلاً در فراخوان همکاری ثبت شده است و ثبت تکراری امکان‌پذیر نیست.");
    if (!form.gender) return t("جنسیت را انتخاب کنید.");
    // فاز ۹۱ - تاریخ با تقویم شمسی انتخاب می‌شود؛ تایپ مستقیم نیست
    if (!/^\d{4}\/\d{2}\/\d{2}$/.test(form.birth_date.trim())) return t("تاریخ تولد را از تقویم انتخاب کنید.");
    // فاز ۹۳ — محدودهٔ سن ثبت‌نام: حداقل ۱۸ و حداکثر ۸۰ سال (سن تکمیل‌شده)
    const age = completedAgeFromJalali(form.birth_date);
    if (age >= 0 && age < minAge) return `${t("حداقل سن برای ثبت‌نام")} ${faNum(minAge)} ${t("سال است؛ تاریخ تولد انتخاب‌شده کمتر از")} ${faNum(minAge)} ${t("سال دارد.")}`;
    if (age >= 0 && age > maxAge) return `${t("حداکثر سن برای ثبت‌نام")} ${faNum(maxAge)} ${t("سال است؛ تاریخ تولد انتخاب‌شده بیش از")} ${faNum(maxAge)} ${t("سال دارد.")}`;
    if (isMale && !form.military_status) return t("وضعیت سربازی را برای متقاضی مرد انتخاب کنید.");
    if (!form.education_degree) return t("مدرک تحصیلی را انتخاب کنید.");
    if (!form.education_field.trim()) return t("رشته تحصیلی را وارد کنید.");
    if (!form.license_status) return t("وضعیت پروانه را انتخاب کنید.");
    if (form.license_status === "valid" && !form.license_number?.trim()) return t("شماره پروانه الزامی است.");
    if (!form.center_ownership) return t("مالکیت مرکز را انتخاب کنید.");
    if (!selectedProvinceName) return t("استان را انتخاب کنید.");
    if (!form.county_name) return t("شهرستان را انتخاب کنید.");
    if (!form.phone.trim()) return t("شماره تلفن ثابت را وارد کنید.");
    if (form.terms_accepted !== true) return t("پذیرش قوانین و شرایط الزامی است.");
    if (!form.captcha_answer.trim()) return t("پاسخ کپچا را وارد کنید.");
    return "";
  };

  // فاز ۹۲ - پیش‌آزمون فایل‌ها در مرورگر: پیش از بارگذاری سنگین، فایل اجباری
  // گم‌شده/حجم بیش از سقف/پسوند ممنوع را همان‌جا رد می‌کنیم تا کاربر ۳۵ مگابایت
  // را نفرستد و بعد با ۴۲۲ برگردد.
  const clientFileErrors = (): Record<string, string> => {
    const out: Record<string, string> = {};
    if (!meta) return out;
    for (const f of meta.file_fields) {
      const file = files[f.key];
      if (!file) {
        if (f.required) out[f.label] = t("انتخاب این فایل الزامی است.");
        continue;
      }
      if (file.size > meta.max_file_size_bytes) {
        out[f.label] = `${t("حجم فایل بیش از")} ${faSize(meta.max_file_size_bytes)} ${t("است؛ فایل کوچک‌تری انتخاب کنید.")}`;
        continue;
      }
      const ext = (file.name.split(".").pop() || "").toLowerCase();
      if (!meta.allowed_extensions.includes(ext)) {
        out[f.label] = t("تنها فایل‌های PDF و تصویری (JPG، JPEG، PNG) پذیرفته می‌شود.");
      }
    }
    return out;
  };

  // فاز ۹۲ - کلید خطای فایل سرور («files.national_id_card») به برچسب فارسی همان فیلد
  const fileErrorLabel = (key: string): string => {
    if (!key.startsWith("files.")) return key;
    const fk = key.slice("files.".length);
    return meta?.file_fields.find((f) => f.key === fk)?.label ?? fk;
  };

  // فاز ۹۷ — گام اول «ذخیره»: فقط اعتبارسنجی کامل؛ سپس صفحهٔ بازبینی (تاییدیه) باز می‌شود
  const onSubmit = () => {
    setErrorText("");
    setFieldErrors({});
    const clientError = clientValidate();
    const fileErrors = clientFileErrors();
    if (clientError || Object.keys(fileErrors).length > 0) {
      setFieldErrors(fileErrors);
      setErrorText(
        clientError
          || t("فایل‌های ستاره‌دار الزامی را با حجم و قالب مجاز انتخاب کنید؛ جزئیات زیر هر فایل آمده است."),
      );
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    setConfirmed(false);
    setReviewOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  // فاز ۹۷ — گام دوم «ذخیرهٔ نهایی»: ارسال واقعی فرم + فایل‌ها با نوار پیشرفت بارگذاری
  const doSubmit = async () => {
    setErrorText("");
    setFieldErrors({});
    const provinceRow = provinces.find((p) => String(p.id) === String(form.province_id));
    const payload = {
      first_name: form.first_name,
      last_name: form.last_name,
      national_code: form.national_code.trim(),
      gender: form.gender,
      birth_date: form.birth_date.trim(),
      military_status: isMale ? form.military_status : null,
      education_degree: form.education_degree,
      education_field: form.education_field,
      license_status: form.license_status,
      license_number: form.license_number || null,
      license_description: form.license_description || null,
      center_ownership: form.center_ownership,
      province_name: provinceRow?.name ?? "",
      county_name: form.county_name,
      phone: form.phone.trim(),
      mobile_number: form.mobile_number || null,
      postal_code: form.postal_code || null,
      address: form.address || null,
      individual_rooms: Number(form.individual_rooms) || 0,
      group_rooms: Number(form.group_rooms) || 0,
      child_rooms: Number(form.child_rooms) || 0,
      counselors_count: Number(form.counselors_count) || 0,
      has_waiting_space: form.has_waiting_space,
      accepts_company_pattern: form.accepts_company_pattern,
      has_accessibility: form.has_accessibility,
      terms_accepted: form.terms_accepted,
      captcha_id: captcha?.captcha_id ?? "",
      captcha_answer: form.captcha_answer.trim(),
      session_id: sessionId,
    };
    const pickedFiles: Record<string, File> = {};
    for (const [key, file] of Object.entries(files)) {
      if (file) pickedFiles[key] = file;
    }
    setSubmitting(true);
    try {
      const result = await submitFarakhan(payload, pickedFiles, (pct) => setProgress(pct));
      setTrackingCode(result.tracking_code);
      clearSavedSession();
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      // فاز ۹۷ — خطا → بازگشت به فرم با پیام‌ها (دادهٔ فرم حفظ می‌شود)
      setReviewOpen(false);
      // فاز ۹۱ - مدیریت کامل خطا: اعتبارسنجی روی فیلدها، سرور/شبکه با پیام روشن فارسی؛
      // دادهٔ فرم همیشه حفظ می‌شود و کپچا تازه می‌شود
      if (err instanceof FarakhanValidationError) {
        setFieldErrors(err.errors);
        const names = Object.keys(err.errors);
        const msgs = Object.values(err.errors).join(" ");
        // فاز ۹۲ - نشست سرور منقضی/گم‌شده (مثلاً ری‌استارت سرویس یا سقف یک ساعت):
        // به‌جای بن‌بست، نشست تازه از سرور گرفته می‌شود و کاربر فقط یک‌بار دیگر
        // «ذخیرهٔ فرم» را می‌زند؛ داده‌های فرم حفظ می‌شوند.
        if (msgs.includes(t("مهلت")) || msgs.includes(t("نشست"))) {
          try {
            const m = await fetchFarakhanMeta();
            const dl = Date.now() + Math.max(60, m.session_ttl_seconds || 3600) * 1000;
            setSessionId(m.session_id);
            setDeadline(dl);
            setExpired(false);
            try { sessionStorage.setItem(SESSION_KEY, JSON.stringify({ sid: m.session_id, deadline: dl })); } catch { /* بی‌اهمیت */ }
            setErrorText(t("نشست فرم تازه‌سازی شد؛ کپچای جدید را وارد کنید و دوباره «ذخیره» و سپس «ذخیرهٔ نهایی» را بزنید. اطلاعات شما حفظ شده است."));
          } catch {
            setErrorText(t("مهلت تکمیل فرم منقضی شده است؛ لطفاً صفحه را دوباره باز کنید."));
          }
          loadCaptcha();
          setForm((prev) => ({ ...prev, captcha_answer: "" }));
          window.scrollTo({ top: 0, behavior: "smooth" });
          return;
        }
        setErrorText(
          names.length > 0
            ? `${t("ثبت ناموفق بود؛ این موارد را اصلاح کنید")}: ${names.map(fileErrorLabel).join("، ")} — ${t("جزئیات هر فیلد زیر همان فیلد نمایش داده شده است.")}`
            : t("ثبت فرم ناموفق بود؛ موارد اعلام‌شده را اصلاح کنید."),
        );
      } else if (err instanceof FarakhanServerError) {
        setFieldErrors({});
        // فاز ۹۲ - کد وضعیت HTTP در پیام می‌آید تا گزارش کاربر برای ریشه‌یابی کافی باشد
        setErrorText(err.status > 0 ? `${err.message} (${t("کد خطا")}: ${err.status})` : err.message);
      } else {
        setFieldErrors({});
        setErrorText(err instanceof Error ? err.message : t("خطا در ثبت فرم فراخوان"));
      }
      loadCaptcha();
      setForm((prev) => ({ ...prev, captcha_answer: "" }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } finally {
      setSubmitting(false);
    }
  };

  if (trackingCode) {
    return (
      <Box>
        <Header />
        <Container maxWidth="sm" sx={{ py: { xs: 6, md: 10 }, minHeight: "60vh" }}>
          <Paper elevation={0} sx={{ border: "1px solid #f3dce2", borderRadius: 4, p: { xs: 3, md: 5 }, textAlign: "center" }}>
            <Typography variant="h4" fontWeight={800} color="primary.main" gutterBottom>
              {t("ثبت‌نام شما انجام شد")}
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
              {t("اطلاعات فراخوان همکاری با موفقیت ذخیره شد. کد پیگیری شما برای پیگیری‌های بعدی")}
            </Typography>
            <Box
              sx={{
                display: "inline-block", px: 4, py: 1.5, mb: 3, borderRadius: 3,
                background: "linear-gradient(135deg,#fdf3f5,#ffffff)", border: "1px dashed #F472B6",
                fontFamily: "monospace", fontSize: 24, fontWeight: 800, color: "primary.dark",
                letterSpacing: 1, direction: "ltr",
              }}
            >
              {trackingCode}
            </Box>
            <Typography variant="body2" color="text.secondary">
              {t("کارشناسان ما پس از بررسی مدارک با شما تماس می‌گیرند. این کد را نزد خود نگه دارید.")}
            </Typography>
          </Paper>
        </Container>
        <Footer />
      </Box>
    );
  }

  // فاز ۹۳ — خطای زندهٔ زیر فیلد (کد ملی/تاریخ تولد) مقدم بر خطاهای submit است
  const err = (label: string): string | undefined => liveErrors?.[label] || fieldErrors?.[label];

  // فاز ۹۷ — صفحهٔ بازبینی (گام میانی ثبت دو مرحله‌ای): همهٔ اطلاعات + فایل‌ها +
  // تاییدیه؛ «ذخیرهٔ نهایی» تا علامت‌خوردن تاییدیه غیرفعال است.
  if (reviewOpen) {
    const optLabel = (opts: { value: string; label: string }[] | undefined, v: string): string =>
      opts?.find((o) => o.value === v)?.label ?? v;
    const yesNo = (b: boolean): string => (b ? t("بله") : t("خیر"));
    const reviewRows: { label: string; value: string }[] = [
      { label: t("نام و نام خانوادگی"), value: `${form.first_name.trim()} ${form.last_name.trim()}` },
      { label: t("کد ملی"), value: form.national_code.trim() },
      { label: t("جنسیت"), value: optLabel(meta?.genders, form.gender) },
      { label: t("تاریخ تولد (شمسی)"), value: form.birth_date },
      ...(isMale ? [{ label: t("وضعیت سربازی"), value: optLabel(meta?.military_status_options, form.military_status) }] : []),
      { label: t("مدرک تحصیلی"), value: optLabel(meta?.education_degrees, form.education_degree) },
      { label: t("رشته تحصیلی"), value: form.education_field.trim() },
      { label: t("وضعیت پروانه"), value: optLabel(meta?.license_status_options, form.license_status) },
      ...(form.license_status === "valid" ? [{ label: t("شماره پروانه"), value: form.license_number }] : []),
      ...(form.license_description.trim() ? [{ label: t("توضیحات پروانه"), value: form.license_description }] : []),
      { label: t("مالکیت مرکز"), value: optLabel(meta?.center_ownership_options, form.center_ownership) },
      { label: t("استان / شهرستان"), value: `${selectedProvinceName} / ${form.county_name}` },
      { label: t("تلفن ثابت"), value: form.phone.trim() },
      ...(form.mobile_number.trim() ? [{ label: t("شماره همراه"), value: form.mobile_number }] : []),
      ...(form.postal_code.trim() ? [{ label: t("کدپستی"), value: form.postal_code }] : []),
      ...(form.address.trim() ? [{ label: t("نشانی مرکز"), value: form.address }] : []),
      { label: t("اتاق انفرادی / گروهی / کودک"), value: `${faNum(form.individual_rooms)} / ${faNum(form.group_rooms)} / ${faNum(form.child_rooms)}` },
      { label: t("تعداد مشاوران"), value: faNum(form.counselors_count) },
      { label: t("فضای انتظار مناسب"), value: yesNo(form.has_waiting_space) },
      { label: t("الگوی شرکت‌ها را می‌پذیرد"), value: yesNo(form.accepts_company_pattern) },
      { label: t("دسترسی‌پذیری معلولیت"), value: yesNo(form.has_accessibility) },
    ];
    return (
      <Box>
        <Header />
        <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 }, minHeight: "60vh" }}>
          <Typography variant="h4" fontWeight={800} color="primary.main" gutterBottom>
            {t("بازبینی اطلاعات پیش از ذخیرهٔ نهایی")}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
            {t("همهٔ موارد را بررسی کنید؛ پس از زدن «ذخیرهٔ نهایی» اطلاعات ارسال می‌شود و تغییر خودکار ندارد.")}
          </Typography>
          {errorText && (
            <Alert severity="error" sx={{ mb: 2 }} onClose={() => setErrorText("")}>
              {errorText}
            </Alert>
          )}
          <Paper elevation={0} sx={{ border: "1px solid #f3dce2", borderRadius: 4, overflow: "hidden" }}>
            {reviewRows.map((row) => (
              <Box
                key={row.label}
                sx={{
                  display: "grid", gridTemplateColumns: { xs: "1fr", sm: "220px 1fr" },
                  gap: { xs: 0.25, sm: 2 }, px: { xs: 2, md: 3 }, py: 1,
                  borderBottom: "1px solid #fdf3f5",
                }}
              >
                <Typography variant="caption" color="text.secondary">{row.label}</Typography>
                <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", wordBreak: "break-word" }}>
                  {row.value.trim() || "—"}
                </Typography>
              </Box>
            ))}
            {meta && (
              <Box sx={{ px: { xs: 2, md: 3 }, py: 2 }}>
                <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
                  {t("مدارک انتخاب‌شده")}
                </Typography>
                <Stack spacing={0.5}>
                  {meta.file_fields.map((f) => {
                    const file = files[f.key] ?? null;
                    return (
                      <Typography key={f.key} variant="body2" color={file ? "text.primary" : "text.secondary"}>
                        • {f.label}{f.required ? ` (${t("الزامی")})` : ""}: {file ? `${file.name} — ${faSize(file.size)}` : t("انتخاب نشده")}
                      </Typography>
                    );
                  })}
                </Stack>
              </Box>
            )}
          </Paper>

          <Box sx={{ mt: 3 }}>
            <FormControlLabel
              control={<Checkbox checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} disabled={submitting} />}
              label={(
                <Typography variant="body2">
                  <b>{t("تاییدیه")}:</b> {t("صحت همهٔ اطلاعات بالا را بررسی کردم و تأیید می‌کنم.")}
                </Typography>
              )}
            />
            {submitting && (
              <Box sx={{ mb: 2, mt: 1 }}>
                <LinearProgress variant="determinate" value={progress} sx={{ height: 10, borderRadius: 5, mb: 1 }} />
                <Typography variant="caption" color="text.secondary">
                  {t("در حال ارسال اطلاعات و فایل‌ها…")} {faNum(progress)}٪ — {t("لطفاً صفحه را نبندید و دکمه را عوض نکنید.")}
                </Typography>
              </Box>
            )}
            <Stack direction="row" spacing={2} flexWrap="wrap" sx={{ mt: 1 }}>
              <Button
                variant="outlined"
                size="large"
                disabled={submitting}
                onClick={() => { setReviewOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                {t("بازگشت و ویرایش")}
              </Button>
              <Button
                variant="contained"
                size="large"
                disabled={submitting || !confirmed || captcha === null}
                onClick={doSubmit}
                sx={{ px: 6 }}
              >
                {submitting ? `${t("در حال ذخیره…")} ${faNum(progress)}٪` : t("ذخیرهٔ نهایی")}
              </Button>
            </Stack>
            {!confirmed && !submitting && (
              <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
                {t("برای فعال‌شدن «ذخیرهٔ نهایی»، تاییدیه را علامت بزنید.")}
              </Typography>
            )}
          </Box>
        </Container>
        <Footer />
      </Box>
    );
  }

  return (
    <Box>
      <Header />
      <Box sx={{ background: "linear-gradient(180deg,#fdf3f5 0%,#ffffff 100%)", pb: 6 }}>
        <Container maxWidth="md" sx={{ py: { xs: 4, md: 6 }, minHeight: "60vh" }}>
          <Typography variant="h3" fontWeight={800} color="primary.main" textAlign="center">
            {t("فراخوان همکاری کلینک ها مرکز همکار")}
          </Typography>
          <Typography variant="body1" color="text.secondary" textAlign="center" sx={{ mb: 4 }}>
            {t("فرم ثبت‌نام همکاری مراکز مشاوره و روان‌شناسان — لطفاً همهٔ بخش‌ها را با دقت تکمیل کنید.")}
            {t("فیلدهای ستاره‌دار الزامی‌اند.")}
          </Typography>

          {/* فاز ۸۹ - شمارش معکوس یک‌ساعته: از لحظهٔ ورود به صفحه، یک ساعت فرصت تکمیل و ذخیره */}
          {(deadline !== null || expired) && (
            <Alert
              severity={expired ? "error" : remaining <= 300 ? "warning" : "info"}
              icon={<TimerIcon />}
              sx={{ mb: 3, "& .MuiAlert-message": { width: "100%" } }}
            >
              {expired ? (
                <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap" justifyContent="space-between">
                  <Typography variant="body2">
                    {t("مهلت یک‌ساعتهٔ تکمیل فرم منقضی شد. برای ثبت‌نام باید فرم را از ابتدا شروع کنید.")}
                  </Typography>
                  <Button size="small" variant="outlined"
                    onClick={() => { clearSavedSession(); window.location.reload(); }}>
                    {t("شروع دوباره")}
                  </Button>
                </Stack>
              ) : (
                <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" justifyContent="space-between">
                  <Typography variant="body2">
                    {t("برای تکمیل و ذخیرهٔ این فرم یک ساعت فرصت دارید؛ پس از آن مهلت منقضی می‌شود و فرم باید از ابتدا پر شود.")}
                  </Typography>
                  <Box
                    sx={{
                      fontFamily: "monospace", fontSize: 22, fontWeight: 800, direction: "ltr",
                      color: remaining <= 300 ? "warning.dark" : "primary.dark",
                      px: 1.5, py: 0.25, borderRadius: 2,
                      background: "#fbf7f4", border: "1px solid #f3dce2",
                    }}
                    role="timer" aria-label={t("زمان باقی‌مانده برای تکمیل فرم")}
                  >
                    {faClock(remaining)}
                  </Box>
                </Stack>
              )}
            </Alert>
          )}

          {errorText && (
            <Alert severity="error" sx={{ mb: 3 }} onClose={() => setErrorText("")}>
              {errorText}
            </Alert>
          )}
          {Object.keys(fieldErrors).length > 0 && (
            <Alert severity="warning" sx={{ mb: 3 }}>
              <Stack spacing={0.5}>
                {Object.entries(fieldErrors).map(([label, message]) => (
                  // فاز ۹۲ - کلیدهای «files.*» سرور به برچسب فارسی فیلد فایل نقشه می‌شوند
                  <Typography key={label} variant="body2">• <b>{fileErrorLabel(label)}:</b> {message}</Typography>
                ))}
                <Typography variant="caption" color="text.secondary">
                  {t("اطلاعات واردشدهٔ شما حفظ شده است؛ فقط موارد بالا را اصلاح کنید و دوباره ذخیره کنید.")}
                </Typography>
              </Stack>
            </Alert>
          )}

          {meta === null ? (
            <Stack alignItems="center" py={8} role="status" aria-label={t("در حال بارگذاری فرم")}>
              <CircularProgress sx={{ color: "primary.main" }} />
            </Stack>
          ) : (
            /* فاز ۸۹ - با انقضای مهلت، همهٔ ورودی‌های فرم یکجا غیرفعال می‌شوند */
            <fieldset disabled={expired} style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
            <Stack spacing={3}>
              {/* ── بخش ۱: مشخصات کلینک / مرکز مشاوره ── */}
              <SectionCard title={t("۱. مشخصات کلینک / مرکز مشاوره")}>
                <Grid container spacing={2.5}>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth required size="small" label={t("نام")} value={form.first_name}
                      error={!!err("نام")} helperText={err("نام")}
                      onChange={(e) => set("first_name", e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth required size="small" label={t("نام خانوادگی")} value={form.last_name}
                      error={!!err("نام خانوادگی")} helperText={err("نام خانوادگی")}
                      onChange={(e) => set("last_name", e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    {/* فاز ۹۳ — کد ملی: الگوریتم + تکراری بودن با بازخورد زنده */}
                    <TextField fullWidth required size="small" label={t("کد ملی")} value={form.national_code}
                      inputProps={{ inputMode: "numeric", maxLength: 10, dir: "ltr" }}
                      error={!!err("کد ملی")}
                      helperText={err("کد ملی") ?? (ncChecking ? t("در حال بررسی تکراری بودن…") : t("۱۰ رقم بدون خط تیره — رقم کنترل الگوریتم بررسی می‌شود"))}
                      onChange={(e) => {
                        set("national_code", e.target.value);
                        setNcDuplicate(false);
                        setLiveError("کد ملی", null);
                      }}
                      onBlur={onNationalCodeBlur} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("جنسیت")}>
                      <InputLabel>{t("جنسیت")}</InputLabel>
                      <Select value={form.gender} label={t("جنسیت")} onChange={(e) => set("gender", e.target.value)}>
                        {meta.genders.map((g) => (
                          <MenuItem key={g.value} value={g.value}>{g.label}</MenuItem>
                        ))}
                      </Select>
                      {err("جنسیت") && <FormHelperText>{err("جنسیت")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    {/* فاز ۹۱ - تاریخ تولد شمسی با تقویم؛ تایپ مستقیم ممنوع */}
                    {/* فاز ۹۳ - تقویم فقط بازهٔ سن مجاز (۱۸ تا ۸۰ سال) را می‌دهد */}
                    <JalaliDatePicker
                      label={t("تاریخ تولد (شمسی)")}
                      value={form.birth_date}
                      onChange={(v) => {
                        set("birth_date", v);
                        const pickedAge = v ? completedAgeFromJalali(v) : -1;
                        if (pickedAge >= 0 && pickedAge < minAge) {
                          setLiveError("تاریخ تولد", `${t("حداقل سن برای ثبت‌نام")} ${faNum(minAge)} ${t("سال است.")}`);
                        } else if (pickedAge >= 0 && pickedAge > maxAge) {
                          setLiveError("تاریخ تولد", `${t("حداکثر سن برای ثبت‌نام")} ${faNum(maxAge)} ${t("سال است.")}`);
                        } else {
                          setLiveError("تاریخ تولد", null);
                        }
                      }}
                      required
                      minJalali={birthBounds.minJalali}
                      maxJalali={birthBounds.maxJalali}
                      rangeHint={`${t("بازهٔ مجاز سن")}: ${faNum(minAge)} ${t("تا")} ${faNum(maxAge)} ${t("سال — تاریخ خارج از این بازه قابل انتخاب نیست")}`}
                      error={!!err("تاریخ تولد")}
                      helperText={err("تاریخ تولد") ?? `${t("انتخاب از تقویم شمسی — سن مجاز")}: ${faNum(minAge)} ${t("تا")} ${faNum(maxAge)} ${t("سال")}`}
                    />
                  </Grid>
                  {isMale && (
                    <Grid item xs={12} sm={6}>
                      <FormControl fullWidth required size="small" error={!!err("وضعیت سربازی")}>
                        <InputLabel>{t("وضعیت سربازی")}</InputLabel>
                        <Select value={form.military_status} label={t("وضعیت سربازی")}
                          onChange={(e) => set("military_status", e.target.value)}>
                          {meta.military_status_options.map((m) => (
                            <MenuItem key={m.value} value={m.value}>{m.label}</MenuItem>
                          ))}
                        </Select>
                        {err("وضعیت سربازی") && <FormHelperText>{err("وضعیت سربازی")}</FormHelperText>}
                      </FormControl>
                    </Grid>
                  )}
                </Grid>
              </SectionCard>

              {/* ── بخش ۲: تحصیلات و پروانه ── */}
              <SectionCard title={t("۲. تحصیلات و پروانه فعالیت")}>
                <Grid container spacing={2.5}>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("مدرک تحصیلی")}>
                      <InputLabel>{t("مدرک تحصیلی")}</InputLabel>
                      <Select value={form.education_degree} label={t("مدرک تحصیلی")}
                        onChange={(e) => set("education_degree", e.target.value)}>
                        {meta.education_degrees.map((d) => (
                          <MenuItem key={d.value} value={d.value}>{d.label}</MenuItem>
                        ))}
                      </Select>
                      {err("مدرک تحصیلی") && <FormHelperText>{err("مدرک تحصیلی")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth required size="small" label={t("رشته تحصیلی")} value={form.education_field}
                      error={!!err("رشته تحصیلی")} helperText={err("رشته تحصیلی")}
                      onChange={(e) => set("education_field", e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("وضعیت پروانه")}>
                      <InputLabel>{t("وضعیت پروانهٔ مرکز")}</InputLabel>
                      <Select value={form.license_status} label={t("وضعیت پروانهٔ مرکز")}
                        onChange={(e) => set("license_status", e.target.value)}>
                        {meta.license_status_options.map((l) => (
                          <MenuItem key={l.value} value={l.value}>{l.label}</MenuItem>
                        ))}
                      </Select>
                      {err("وضعیت پروانه") && <FormHelperText>{err("وضعیت پروانه")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  {form.license_status === "valid" && (
                    <Grid item xs={12} sm={6}>
                      <TextField fullWidth required size="small" label={t("شماره پروانه")} value={form.license_number ?? ""}
                        inputProps={{ dir: "ltr" }}
                        error={!!err("شماره پروانه")} helperText={err("شماره پروانه")}
                        onChange={(e) => set("license_number", e.target.value)} />
                    </Grid>
                  )}
                  <Grid item xs={12}>
                    <TextField fullWidth multiline minRows={2} size="small"
                      label={t("توضیحات پروانه (اختیاری)")} value={form.license_description ?? ""}
                      error={!!err("توضیحات پروانه")} helperText={err("توضیحات پروانه")}
                      onChange={(e) => set("license_description", e.target.value)} />
                  </Grid>
                </Grid>
              </SectionCard>

              {/* ── بخش ۳: مرکز ── */}
              <SectionCard title={t("۳. مشخصات مرکز")}>
                <Grid container spacing={2.5}>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("مالکیت مرکز")}>
                      <InputLabel>{t("مالکیت مرکز")}</InputLabel>
                      <Select value={form.center_ownership} label={t("مالکیت مرکز")}
                        onChange={(e) => set("center_ownership", e.target.value)}>
                        {meta.center_ownership_options.map((o) => (
                          <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                        ))}
                      </Select>
                      {err("مالکیت مرکز") && <FormHelperText>{err("مالکیت مرکز")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("استان")}>
                      <InputLabel>{t("استان")}</InputLabel>
                      <Select value={form.province_id} label={t("استان")}
                        onChange={(e) => { set("province_id", e.target.value); set("county_name", ""); }}>
                        {provinces.map((p) => (
                          <MenuItem key={p.id} value={p.id}>{p.name}</MenuItem>
                        ))}
                      </Select>
                      {err("استان") && <FormHelperText>{err("استان")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required size="small" error={!!err("شهرستان")} disabled={!form.province_id}>
                      <InputLabel>{t("شهرستان")}</InputLabel>
                      <Select value={form.county_name} label={t("شهرستان")}
                        onChange={(e) => set("county_name", e.target.value)}>
                        {counties.map((c) => (
                          <MenuItem key={c.id} value={c.name}>{c.name}</MenuItem>
                        ))}
                      </Select>
                      {err("شهرستان") && <FormHelperText>{err("شهرستان")}</FormHelperText>}
                    </FormControl>
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth size="small" label={t("کدپستی (اختیاری)")} value={form.postal_code ?? ""}
                      inputProps={{ inputMode: "numeric", maxLength: 10, dir: "ltr" }}
                      error={!!err("کدپستی")} helperText={err("کدپستی") || "۱۰ رقم"}
                      onChange={(e) => set("postal_code", e.target.value)} />
                  </Grid>
                  <Grid item xs={12}>
                    <TextField fullWidth multiline minRows={2} size="small" label={t("نشانی مرکز (اختیاری)")}
                      value={form.address ?? ""}
                      error={!!err("نشانی")} helperText={err("نشانی")}
                      onChange={(e) => set("address", e.target.value)} />
                  </Grid>
                </Grid>
              </SectionCard>

              {/* ── بخش ۴: تماس ── */}
              <SectionCard title={t("۴. اطلاعات تماس")}>
                <Grid container spacing={2.5}>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth required size="small" label={t("تلفن ثابت")} placeholder="02112345678"
                      value={form.phone} inputProps={{ inputMode: "tel", dir: "ltr", maxLength: 15 }}
                      error={!!err("تلفن ثابت")} helperText={err("تلفن ثابت") || "با کد شهر — مثال 02112345678"}
                      onChange={(e) => set("phone", e.target.value)} />
                  </Grid>
                  <Grid item xs={12} sm={6}>
                    <TextField fullWidth size="small" label={t("شماره همراه (اختیاری)")} placeholder="09123456789"
                      value={form.mobile_number ?? ""} inputProps={{ inputMode: "tel", dir: "ltr", maxLength: 15 }}
                      error={!!err("شماره همراه")} helperText={err("شماره همراه")}
                      onChange={(e) => set("mobile_number", e.target.value)} />
                  </Grid>
                </Grid>
              </SectionCard>

              {/* ── بخش ۵: ظرفیت و امکانات ── */}
              <SectionCard title={t("۵. ظرفیت کلینک / مرکز مشاوره")}>
                <Grid container spacing={2.5}>
                  <Grid item xs={6} sm={3}>
                    <TextField fullWidth size="small" type="number" label={t("اتاق انفرادی")} value={form.individual_rooms}
                      inputProps={{ min: 0, dir: "ltr" }}
                      error={!!err("اتاق انفرادی")} onChange={(e) => set("individual_rooms", Number(e.target.value || 0))} />
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <TextField fullWidth size="small" type="number" label={t("اتاق گروهی")} value={form.group_rooms}
                      inputProps={{ min: 0, dir: "ltr" }}
                      error={!!err("اتاق گروهی")} onChange={(e) => set("group_rooms", Number(e.target.value || 0))} />
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <TextField fullWidth size="small" type="number" label={t("اتاق کودک")} value={form.child_rooms}
                      inputProps={{ min: 0, dir: "ltr" }}
                      error={!!err("اتاق کودک")} onChange={(e) => set("child_rooms", Number(e.target.value || 0))} />
                  </Grid>
                  <Grid item xs={6} sm={3}>
                    <TextField fullWidth size="small" type="number" label={t("تعداد مشاوران")} value={form.counselors_count}
                      inputProps={{ min: 0, dir: "ltr" }}
                      error={!!err("تعداد مشاوران")} onChange={(e) => set("counselors_count", Number(e.target.value || 0))} />
                  </Grid>
                  <Grid item xs={12}>
                    <Stack divider={<Divider flexItem />} sx={{ borderTop: "1px solid #f3dce2", borderBottom: "1px solid #f3dce2" }}>
                      <FormControlLabel sx={{ py: 1 }}
                        control={<Switch checked={form.has_waiting_space} onChange={(e) => set("has_waiting_space", e.target.checked)} />}
                        label={t("فضای انتظار مناسب دارد")} />
                      <FormControlLabel sx={{ py: 1 }}
                        control={<Switch checked={form.accepts_company_pattern} onChange={(e) => set("accepts_company_pattern", e.target.checked)} />}
                        label={t("الگوی شرکت‌ها را می‌پذیرد")} />
                      <FormControlLabel sx={{ py: 1 }}
                        control={<Switch checked={form.has_accessibility} onChange={(e) => set("has_accessibility", e.target.checked)} />}
                        label={t("دسترسی‌پذیری افراد با معلولیت دارد")} />
                    </Stack>
                  </Grid>
                </Grid>
              </SectionCard>

              {/* ── بخش ۶: فایل‌ها ── */}
              <SectionCard title={t("۶. بارگذاری مدارک")}
                subtitle={`${t("فایل‌های PDF یا تصویری — حداکثر")} ${faSize(meta.max_file_size_bytes)} ${t("هر فایل و حداکثر")} ${faNum(meta.max_files)} ${t("فایل")}`}>
                <Stack spacing={1.5}>
                  {meta.file_fields.map((f) => (
                    <FilePicker key={f.key} field={f} meta={meta} file={files[f.key] ?? null}
                      onPick={(key, file) => setFiles((prev) => ({ ...prev, [key]: file }))} />
                  ))}
                </Stack>
              </SectionCard>

              {/* ── بخش ۷: قوانین + کپچا + ثبت ── */}
              <SectionCard title={t("۷. قوانین و ثبت نهایی")}>
                <Stack spacing={2.5}>
                  <FormControlLabel
                    control={<Checkbox checked={form.terms_accepted} onChange={(e) => set("terms_accepted", e.target.checked)} />}
                    label={(
                      <Typography variant="body2">
                        {t("قوانین و شرایط همکاری را می‌پذیرم و صحت اطلاعات واردشده را تأیید می‌کنم.")}
                      </Typography>
                    )}
                  />
                  {err("پذیرش قوانین") && <FormHelperText error>{err("پذیرش قوانین")}</FormHelperText>}

                  <Divider />

                  <Box>
                    <Typography variant="subtitle2" fontWeight={800} sx={{ mb: 1 }}>
                      {t("کپچای امنیتی — حاصل‌جمع دو عدد را وارد کنید")}
                    </Typography>
                    <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
                      <Paper
                        elevation={0}
                        sx={{ border: "1px solid #e5e7f0", borderRadius: 2, p: 0.5, bgcolor: "#fff" }}
                        aria-label={t("تصویر کپچای محاسبهٔ دو عدد")}
                      >
                        {captcha ? (
                          <img
                            src={`data:image/svg+xml;utf8,${encodeURIComponent(captcha.svg)}`}
                            alt={t("کپچا: حاصل‌جمع دو عدد")}
                            width={190}
                            height={54}
                            style={{ display: "block" }}
                          />
                        ) : (
                          <Box sx={{ width: 190, height: 54, display: "grid", placeItems: "center" }}>
                            <CircularProgress size={22} sx={{ color: "primary.main" }} />
                          </Box>
                        )}
                      </Paper>
                      <IconButton onClick={loadCaptcha} aria-label={t("کپچای تازه")} title={t("کپچای تازه")}>
                        <RefreshIcon />
                      </IconButton>
                      <TextField
                        size="small" label={t("پاسخ")} value={form.captcha_answer}
                        inputProps={{ inputMode: "numeric", maxLength: 4, dir: "ltr", style: { width: 90 } }}
                        error={!!err("کپچا")}
                        helperText={err("کپچا") || "مثال: ۷۷"}
                        onChange={(e) => set("captcha_answer", e.target.value)}
                      />
                    </Stack>
                  </Box>

                  <Button
                    variant="contained"
                    size="large"
                    disabled={captcha === null || expired}
                    onClick={onSubmit}
                    sx={{ alignSelf: "flex-start", px: 6 }}
                  >
                    {t("ذخیره")}
                  </Button>
                </Stack>
              </SectionCard>
            </Stack>
            </fieldset>
          )}
        </Container>
      </Box>
      <Footer />
    </Box>
  );
}
