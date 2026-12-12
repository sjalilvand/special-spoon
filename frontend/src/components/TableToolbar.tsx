/**
 * فاز ۱۳۰ — نوار ابزار مشترک جدول‌های پنل.
 * - TableSearch: کادر جست‌وجو با تأخیر ۳۵۰ms (درخواست سرور با هر تایپ نمی‌رود)
 * - RowsPerPageSelect: انتخاب تعداد سطرها — گزینه‌های ۱۰/۲۰/۵۰/۱۰۰/۲۰۰، پیش‌فرض ۱۰
 * استفاده در همهٔ جدول‌های فهرست‌های پنل (سند فاز ۱۳۰).
 */
import { Box, FormControl, InputLabel, MenuItem, Select, TextField } from "@mui/material";
import { useEffect, useState } from "react";

export const ROWS_PER_PAGE_OPTIONS = [10, 20, 50, 100, 200] as const;
export const DEFAULT_ROWS_PER_PAGE = 10;

export function TableSearch({
  value, onChange, label = "جست‌وجو", placeholder = "نام، کد، شماره…", minWidth = 240,
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  placeholder?: string;
  minWidth?: number;
}) {
  const [local, setLocal] = useState(value);
  // همگام‌سازی بیرونی → داخلی (مثلاً ریست فیلترها)
  useEffect(() => { setLocal(value); }, [value]);
  // تأخیر ارسال
  useEffect(() => {
    if (local === value) return;
    const t = setTimeout(() => onChange(local), 350);
    return () => clearTimeout(t);
  }, [local, value, onChange]);
  return (
    <TextField
      size="small"
      label={label}
      placeholder={placeholder}
      value={local}
      onChange={(e) => setLocal(e.target.value)}
      sx={{ minWidth }}
    />
  );
}

export function RowsPerPageSelect({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <FormControl size="small" sx={{ minWidth: 132 }}>
      <InputLabel>تعداد سطرها</InputLabel>
      <Select
        label="تعداد سطرها"
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      >
        {ROWS_PER_PAGE_OPTIONS.map((n) => (
          <MenuItem key={n} value={n}>{n.toLocaleString("fa-IR")}</MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

/** ردیف ابزار بالا: جست‌وجو + انتخاب تعداد سطرها (و هر کنترل دیگر از سوی صفحه) */
export function TableToolbar({
  search, onSearchChange, rowsPerPage, onRowsPerPageChange, searchLabel, searchPlaceholder, children,
}: {
  search: string;
  onSearchChange: (v: string) => void;
  rowsPerPage: number;
  onRowsPerPageChange: (n: number) => void;
  searchLabel?: string;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}) {
  return (
    <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap", mb: 2 }}>
      {children}
      <Box sx={{ flex: 1 }} />
      <TableSearch
        value={search}
        onChange={onSearchChange}
        label={searchLabel}
        placeholder={searchPlaceholder}
      />
      <RowsPerPageSelect value={rowsPerPage} onChange={onRowsPerPageChange} />
    </Box>
  );
}

/** فیلتر سمت کلاینت برای جدول‌های بدون جست‌وجوی سرور — روی همهٔ ستون‌های متنی می‌زند */
export function clientFilter<T>(rows: T[], search: string, pick: (row: T) => string): T[] {
  const q = search.trim().toLowerCase();
  if (!q) return rows;
  return rows.filter((r) => pick(r).toLowerCase().includes(q));
}
