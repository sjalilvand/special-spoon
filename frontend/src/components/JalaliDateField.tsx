import { useMemo, useRef, useState, type FocusEvent, type MouseEvent } from "react";
import { createPortal } from "react-dom";
import { Box, Paper, TextField, Typography } from "@mui/material";
import { Calendar } from "react-multi-date-picker";
import persian from "react-date-object/calendars/persian";
import persian_fa from "react-date-object/locales/persian_fa";
// eslint-disable-next-line @typescript-eslint/no-explicit-any
import DateObject from "react-date-object";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function safeJalaliToIso(d: any): string | undefined {
  if (!d) return undefined;
  try {
    if (typeof d === "object" && typeof d.toDate === "function") {
      const g = d.toDate() as Date;
      if (isNaN(g.getTime())) return undefined;
      return g.toISOString().slice(0, 10);
    }
    const g = d instanceof Date ? d : new Date(String(d));
    if (isNaN(g.getTime())) return undefined;
    return g.toISOString().slice(0, 10);
  } catch {
    return undefined;
  }
}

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
  const closedAtRef = useRef(0);
  const display = useMemo(() => jalaliDisplayText(typeof value === "string" ? value : undefined), [value]);
  const [panelPos, setPanelPos] = useState<{ left: number; top: number } | null>(null);

  const openPicker = (e: FocusEvent<HTMLElement> | MouseEvent<HTMLElement>) => {
    if (Date.now() - closedAtRef.current < 400) return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(r.width, 300);
    const panelH = 380;
    const left = Math.max(8, Math.min(r.right - width, vw - width - 8));
    const flipUp = vh - r.bottom < panelH + 12 && r.top > panelH + 12;
    const top = flipUp ? Math.max(8, r.top - panelH - 6) : Math.min(r.bottom + 6, vh - panelH - 8);
    setPanelPos({ left, top });
    setAnchor(el);
  };

  const closePicker = () => {
    closedAtRef.current = Date.now();
    setAnchor(null);
    setPanelPos(null);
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
          minWidth: 0,
        }}
        inputProps={{ readOnly: true, "aria-label": label }}
      />
      {anchor && panelPos && typeof document !== "undefined" &&
        createPortal(
          <>
            <Box
              onClick={closePicker}
              sx={{ position: "fixed", inset: 0, zIndex: 9998, bgcolor: "transparent" }}
            />
            <Paper
              className="rose-jalali-popup"
              elevation={12}
              sx={{
                position: "fixed",
                left: panelPos.left,
                top: panelPos.top,
                zIndex: 9999,
                maxHeight: 410,
                overflowY: "auto",
                borderRadius: "20px",
                direction: "rtl",
                p: 0.75,
                bgcolor: "#FFFFFF",
                border: "1.5px solid rgba(223, 102, 116, 0.35)",
                boxShadow: "0 24px 54px -10px rgba(142, 31, 58, 0.32)",
                "& .rmdp-wrapper": { width: "100%", boxShadow: "none" },
              }}
            >
              <Calendar
                value={isoToJalaliObject(value) || undefined}
                onChange={(d) => {
                  onChange(safeJalaliToIso(d));
                  closePicker();
                }}
                calendar={persian}
                locale={persian_fa}
              />
            </Paper>
          </>,
          document.body,
        )}
    </Box>
  );
}
