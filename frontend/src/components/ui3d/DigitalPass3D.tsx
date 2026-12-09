// فاز ۱۲۳ — کارت نوبت دیجیتال سه‌بعدی به سبک کارت پرواز (بند ۲.۲ سند بازطراحی):
// چرخش ۱۸۰ درجه با کلیک/کیبورد؛ روی = مشخصات نوبت، پشت = کد ورود + افزودن به تقویم
// بدون وابستگی جدید (QR اختیاری در آینده با یک کتابخانهٔ کوچک در همین بلوک جا می‌شود)
import { useState } from "react";
import type { ReactNode } from "react";
import type { SxProps } from "@mui/material/styles";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import AccessTimeRoundedIcon from "@mui/icons-material/AccessTimeRounded";
import EventAvailableRoundedIcon from "@mui/icons-material/EventAvailableRounded";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import MeetingRoomRoundedIcon from "@mui/icons-material/MeetingRoomRounded";
import { calmTokens } from "../../theme";
import { formatJalaliDateTime } from "../../utils/jalali";

export interface DigitalPass3DProps {
  code: string;                 // کد ورود (شماره نوبت/پرونده)
  patientName: string;
  counselorName: string;
  scheduledAtIso: string;
  roomLabel?: string | null;    // شعبه / اتاق
  serviceTitle?: string | null;
  note?: string;
}

/** ساخت فایل ICS تقویم از ISO UTC — دانلود بدون وابستگی */
function downloadIcs(p: DigitalPass3DProps) {
  const dt = new Date(p.scheduledAtIso);
  const pad = (x: number) => String(x).padStart(2, "0");
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}00Z`;
  const end = new Date(dt.getTime() + 45 * 60000);
  const esc = (s: string) => s.replace(/([,;])/g, "\\$1").replace(/\n/g, "\\n");
  const ics = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RoseDoctor//Panel//FA", "BEGIN:VEVENT",
    `UID:${p.code}-${dt.getTime()}@rosedoctor.ir`,
    `DTSTAMP:${fmt(new Date())}`, `DTSTART:${fmt(dt)}`, `DTEND:${fmt(end)}`,
    `SUMMARY:${esc("جلسه مشاوره — " + p.counselorName)}`,
    `DESCRIPTION:${esc(`کد ورود: ${p.code}` + (p.roomLabel ? ` — محل: ${p.roomLabel}` : ""))}`,
    p.roomLabel ? `LOCATION:${esc(p.roomLabel)}` : "",
    "END:VEVENT", "END:VCALENDAR",
  ].filter(Boolean).join("\r\n");
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `rose-appointment-${p.code}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

export default function DigitalPass3D(props: DigitalPass3DProps) {
  const [flipped, setFlipped] = useState(false);
  const flip = () => setFlipped((v) => !v);

  return (
    <Box
      sx={{ perspective: 1200, maxWidth: 430, width: "100%", mx: "auto", my: 1 }}
      onClick={flip}
      role="button"
      tabIndex={0}
      aria-label="کارت نوبت — برای چرخش کلیک کنید"
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); flip(); } }}
    >
      <Box
        sx={{
          position: "relative", width: "100%", aspectRatio: "430 / 190",
          transformStyle: "preserve-3d",
          transition: "transform .7s cubic-bezier(.16,1,.3,1)",
          transform: flipped ? "rotateY(-180deg)" : "rotateY(0deg)",
          cursor: "pointer",
        }}
      >
        {/* روی کارت — شبیه کارت پرواز */}
        <PassFace
          sx={{
            background: `linear-gradient(120deg, ${calmTokens.primary.dark} 0%, ${calmTokens.primary.light} 62%, #ffffff 62.2%, #ffffff 100%)`,
            color: "#fff",
          }}
        >
          <Box sx={{ width: "62%", pr: 2.5, py: 2, display: "flex", flexDirection: "column", gap: 0.5 }}>
            <Typography sx={{ fontSize: 11, opacity: 0.9 }}>نوبت مشاوره — رز دکتر</Typography>
            <Box sx={{ display: "flex", alignItems: "baseline", gap: 1 }}>
              <PersonRoundedIcon sx={{ fontSize: 18, opacity: 0.95 }} />
              <Typography sx={{ fontWeight: 800, fontSize: 16 }}>{props.patientName}</Typography>
            </Box>
            <Typography sx={{ fontSize: 13.5, mt: 1, display: "flex", alignItems: "center", gap: 0.5 }}>
              <AccessTimeRoundedIcon sx={{ fontSize: 16 }} />
              {formatJalaliDateTime(props.scheduledAtIso)}
            </Typography>
            {props.serviceTitle && (
              <Typography sx={{ fontSize: 12, opacity: 0.92 }}>{props.serviceTitle}</Typography>
            )}
          </Box>
          <Box sx={{ width: "38%", color: "text.primary", py: 2, px: 1.5, textAlign: "center" }}>
            <Typography sx={{ fontSize: 10.5, color: "text.secondary" }}>کد ورود</Typography>
            <Typography sx={{ fontWeight: 900, fontSize: 22, direction: "ltr", color: calmTokens.primary.dark }}>
              {props.code}
            </Typography>
            {(props.roomLabel || "اتاق مشاوره") && (
              <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 0.5, mt: 1 }}>
                <MeetingRoomRoundedIcon sx={{ fontSize: 15, color: "text.secondary" }} />
                <Typography sx={{ fontSize: 11.5, color: "text.secondary" }}>
                  {props.roomLabel || "اتاق مشاوره"}
                </Typography>
              </Box>
            )}
            <Typography sx={{ fontSize: 10, color: "text.secondary", mt: 1.5 }}>
              برای چرخش کارت کلیک کنید
            </Typography>
          </Box>
        </PassFace>

        {/* پشت کارت — کد ورود بزرگ + افزودن به تقویم */}
        <PassFace
          sx={{
            transform: "rotateY(-180deg)",
            background: `linear-gradient(160deg, ${calmTokens.glass.light}, #ffffff)`,
            backdropFilter: calmTokens.glassBlur,
          }}
        >
          <Box sx={{ p: 2, textAlign: "center", width: "100%" }}>
            <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
              این کد را هنگام ورود به کلینیک به پذیرش نشان دهید
            </Typography>
            <Typography sx={{ fontWeight: 900, fontSize: 30, direction: "ltr", letterSpacing: 2, color: calmTokens.primary.dark, my: 1 }}>
              {props.code}
            </Typography>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 1, flexWrap: "wrap" }}>
              <Typography sx={{ fontSize: 12.5, fontWeight: 700 }}>
                مشاور: {props.counselorName}
              </Typography>
              <Typography sx={{ fontSize: 12, color: "text.secondary" }}>
                ({formatJalaliDateTime(props.scheduledAtIso)})
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              startIcon={<EventAvailableRoundedIcon />}
              onClick={(e) => { e.stopPropagation(); downloadIcs(props); }}
              sx={{ mt: 1.5, borderColor: calmTokens.primary.light, color: calmTokens.primary.dark }}
            >
              افزودن به تقویم
            </Button>
          </Box>
        </PassFace>
      </Box>
    </Box>
  );
}

/** یک روی کارت با خط‌چین جداکنندهٔ بخش ورودی (سوراخ‌کاری کارت پرواز) */
function PassFace({ children, sx }: { children: ReactNode; sx?: SxProps }) {
  return (
    <Box
      sx={{
        position: "absolute", inset: 0,
        borderRadius: `${calmTokens.radiusCard}px`,
        border: "1px solid rgba(15,118,110,.18)",
        boxShadow: calmTokens.elevation.light,
        backfaceVisibility: "hidden",
        display: "flex", alignItems: "center",
        overflow: "hidden",
        ...sx,
      }}
    >
      {children}
      {/* سوراخ‌های گرد بالای خط‌چین — حس کارت ورودی فیزیکی */}
      <Box aria-hidden sx={{ position: "absolute", top: 0, bottom: 0, left: "62%", width: 0, borderLeft: "2px dashed rgba(15,118,110,.25)" }} />
      <Box aria-hidden sx={{ position: "absolute", top: -9, left: "calc(62% - 8px)", width: 16, height: 16, borderRadius: "50%", background: "#F8FAFC" }} />
      <Box aria-hidden sx={{ position: "absolute", bottom: -9, left: "calc(62% - 8px)", width: 16, height: 16, borderRadius: "50%", background: "#F8FAFC" }} />
    </Box>
  );
}
