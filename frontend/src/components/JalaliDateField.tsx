import { useMemo, useRef, useState, type FocusEvent, type MouseEvent } from "react";
import { Box, Paper, TextField, Typography } from "@mui/material";
import { Calendar } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import DateObject from "react-date-object";

/**
 * فاز ۵۹ — رفع باگ تبدیل دوطرفهٔ تاریخ:
 * ۱) value ورودی ISO میلادی («2026-10-29») بود ولی DatePicker با calendar=persian
 *    رشتهٔ خام را «شمسی» تفسیر می‌کرد → نمایش ~۶۲۰ سال جلوتر. حالا رشتهٔ ISO
 *    به Date میلادی تبدیل و سپس به تقویم شمسی نگاشت می‌شود.
 * ۲) safeJalaliToIso اعداد شمسی (مثل ۱۴۰۵/۰۸/۰۷) را عیناً به‌عنوان ISO میلادی
 *    ذخیره می‌کرد → تاریخ‌های ~۵۷۸ سال در آینده در پایگاه‌داده. حالا DateObject
 *    شمسی با toDate() به تاریخ میلادی واقعی تبدیل می‌شود.
 *
 * فاز ۱۱۷ — پنل تقویم با مختصات fixed محاسبه‌شده از مستطیل فیلد (معادل رفتار
 * پرتال‌شدهٔ فاز ۶۲، ولی هرگز از لنگر جدا نمی‌شود و کلامپ در دید است):
 * پنل تقویم به‌جای رندر مطلق داخل ظرف فیلد (که توسط overflow دیالوگ بریده
 * می‌شد) با getBoundingClientRect زیر فیلد رندر می‌شود؛ نتیجه: تقویم کامل
 * (سرصفحهٔ سال + ناوبری ماه) همیشه دیده می‌شود و با لبهٔ دیالوگ برخورد نمی‌کند.
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function safeJalaliToIso(d: any): string | undefined {
  if (!d) return undefined;
  try {
    // خروجی onChange در react-multi-date-picker یک DateObject (تقویم شمسی) است؛
    // toDate() تاریخ میلادی واقعیِ زیرین را برمی‌گرداند.
    if (typeof d === "object" && typeof d.toDate === "function") {
      const g = d.toDate() as Date;
      if (isNaN(g.getTime())) return undefined;
      return g.toISOString().slice(0, 10);
    }
    // دفاعی: Date خام یا رشتهٔ ISO میلادی
    const g = d instanceof Date ? d : new Date(String(d));
    if (isNaN(g.getTime())) return undefined;
    return g.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

/** ISO میلادی → DateObject شمسی برای نمایش درست در تقویم */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function isoToJalaliObject(iso: any) {
  if (!iso) return "";
  try {
    if (typeof iso === "object" && typeof iso.toDate === "function") return iso;
    const g = iso instanceof Date ? iso : new Date(`${String(iso).slice(0, 10)}T00:00:00`);
    if (isNaN(g.getTime())) return "";
    return new DateObject({ date: g, calendar: persian, locale: persian_fa });
  } catch {
    return "";
  }
}

/** ISO میلادی → متن نمایشی شمسی («۱۴۰۵/۰۸/۰۷») برای خودِ فیلد */
function jalaliDisplayText(iso: string | undefined | null): string {
  if (!iso) return "";
  const j = isoToJalaliObject(iso);
  if (!j || typeof j === "string") return "";
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (j as any).format("YYYY/MM/DD") ?? "";
  } catch {
    return "";
  }
}

// فاز ۴۹: فیلد تاریخ تمام‌عرض با minWidth صفر — در گرید/فرم باریک دیگر
// از کادر بیرون نمی‌زند (رفع سرریز تاریخ انقضا در مدارک مشاور و ...)
// فاز ۵۹: تبدیل درست میلادی↔شمسی + نمایش placeholder شمسی
// فاز ۶۲/۱۱۷: تقویم کامل — هیچ‌گاه در دیالوگ بریده یا جدا نمی‌شود
export default function JalaliDateField({
  label, value, onChange, required = false,
}: {
  label: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  value: any;
  onChange: (iso: string | undefined) => void;
  required?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  // فاز ۸۷ — ضد «قفل شدن فرم»: بلافاصله بعد از بستن تقویم، باز شدن مجدد خودکار
  // برای ۴۰۰ms مسدود می‌شود. MUI وقتی Popover بسته می‌شود فوکوس را به TextField
  // برمی‌گرداند؛ آن فوکوسِ برنامه‌ای روی onFocus قبلی دوباره تقویم را باز می‌کرد
  // و همین چرخهٔ باز/بستنِ بی‌پایان، کل فرم را قفل می‌کرد (کاربر نمی‌توانست
  // به هیچ فیلد دیگری برسد). ریشه با سه تغییر قطع شد:
  // ۱) باز شدن فقط با کلیک (onFocus حذف شد)؛
  // ۲) disableRestoreFocus روی Popover (برگرداندن فوکوس دیگر رخ نمی‌دهد)؛
  // ۳) disableAutoFocus/disableEnforceFocus (تلهٔ فوکوسِ Modal به تقویم قفل نمی‌شود).
  const closedAtRef = useRef(0);
  const display = useMemo(() => jalaliDisplayText(typeof value === "string" ? value : undefined), [value]);

  // فاز ۱۱۷ — ضد «تقویم در پایین صفحه»: به‌جای MUI Popover (که در دیالوگ‌های
  // بلند/اسکرول‌دار گاهی از لنگر جدا و بیرون از دید رندر می‌شد)، مستطیل فیلد با
  // getBoundingClientRect خوانده می‌شود و پنل تقویم با position:fixed دقیقاً
  // زیر فیلد — با گیرهٔ چپ و سقفِ کلامپ‌شده در دید — قرار می‌گیرد؛ اگر فاصله تا
  // پایین صفحه کم باشد، به‌صورت رو به بالا باز می‌شود. پنل هیچ‌گاه از فیلد جدا نیست.
  const [panelPos, setPanelPos] = useState<{ left: number; top: number } | null>(null);

  const openPicker = (e: FocusEvent<HTMLElement> | MouseEvent<HTMLElement>) => {
    if (Date.now() - closedAtRef.current < 400) return; // چرخهٔ باز/بستن شکسته می‌شود
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(r.width, 300);
    const panelH = 430;
    const left = Math.max(8, Math.min(r.right - width, vw - width - 8));
    const flipUp = vh - r.bottom < panelH + 12 && r.top > panelH + 12;
    const top = flipUp ? Math.max(8, r.top - panelH - 6) : Math.min(r.bottom + 6, vh - panelH - 8);
    setPanelPos({ left, top });
    setAnchor(el);
  };

  return (
    <Box sx={{ width: "100%", minWidth: 0 }}>
      <Typography variant="caption" color="text.secondary" component="div">
        {label}
        {required ? " *" : ""}
      </Typography>
      <TextField
        fullWidth
        size="small"
        value={display}
        placeholder="انتخاب تاریخ (تقویم شمسی)"
        onClick={openPicker}
        sx={{
          "& .MuiInputBase-input": { cursor: "pointer" },
          // هم‌عرض با بقیهٔ فرم — بدون سرریز در گرید باریک
          minWidth: 0,
        }}
        inputProps={{ readOnly: true, "aria-label": label }}
      />
      {anchor && panelPos && (
        <>
          {/* لایهٔ بستن با کلیک بیرون */}
          <Box
            onClick={() => {
              closedAtRef.current = Date.now();
              setAnchor(null);
              setPanelPos(null);
            }}
            sx={{ position: "fixed", inset: 0, zIndex: 1499 }}
          />
          {/* پنل تقویم — fixed روی مختصات فیلد، گیرهٔ چپ، کلامپ در دید */}
          <Paper
            elevation={8}
            sx={{
              position: "fixed",
              left: panelPos.left,
              top: panelPos.top,
              zIndex: 1500, // بالای دیالوگ‌ها (z-index پیش‌فرض دیالوگ = 1300)
              maxHeight: 430,
              overflowY: "auto",
              borderRadius: 2,
              direction: "rtl",
              "& .rmdp-wrapper": { width: "100%" },
            }}
          >
            <Calendar
              value={isoToJalaliObject(value) || undefined}
              onChange={(d) => {
                onChange(safeJalaliToIso(d));
                closedAtRef.current = Date.now();
                setAnchor(null);
                setPanelPos(null);
              }}
              calendar={persian}
              locale={persian_fa}
            />
          </Paper>
        </>
      )}
    </Box>
  );
}
