/**
 * فاز ۱۳۰ — صفحهٔ «نوبت‌ها» در پنل مدیریت.
 * فهرست کل نوبت‌های سامانه (رزروهای سایت و پنل) در یک جای واحد با:
 * - جست‌وجوی آزاد (مشاور/مراجع/شمارهٔ پرونده/یادداشت) + انتخاب تعداد سطرها
 *   (۱۰/۲۰/۵۰/۱۰۰/۲۰۰ — پیش‌فرض ۱۰) + فیلتر وضعیت
 * - «تغییر رزرو»: جابه‌جایی زمان/مدت/نوع جلسه با دلیل (PATCH اتمیک بک‌اند؛
 *   اعتبارسنجی بازهٔ مشاور و تداخل اسلات سمت سرور انجام می‌شود)
 * - تأیید وضعیت: ثبت انجام / لغو نوبت / عدم حضور (با اعلان خودکار بک‌اند)
 */
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, InputLabel, MenuItem, Paper, Select, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errDetail } from "../api/client";
import {
  APPOINTMENT_STATUS_META, fetchAppointments, updateAppointment,
} from "../api/schedule";
import type { AppointmentRow } from "../api/schedule";
import { SESSION_TYPE_LABEL } from "../api/siteops";
import { formatJalaliDateTime } from "../utils/jalali";
import JalaliDateField from "../components/JalaliDateField";
import { TableToolbar } from "../components/TableToolbar";

const STATUS_FILTERS: { value: string; label: string }[] = [
  { value: "", label: "همه" },
  { value: "scheduled", label: "برنامه‌ریزی‌شده" },
  { value: "done", label: "انجام‌شده" },
  { value: "cancelled", label: "لغوشده" },
  { value: "no_show", label: "عدم حضور" },
];

const DURATIONS = [15, 30, 45, 60, 90, 120];

/** ISO → بخش‌های تاریخ/ساعت محلی برای فرم (همان قرارداد CaseAppointments) */
function isoToLocalParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return {
    date: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    time: `${p(d.getHours())}:${p(d.getMinutes())}`,
  };
}

function RescheduleDialog({
  row, onClose,
}: {
  row: AppointmentRow | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState<string | undefined>(undefined);
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState<number>(45);
  const [sessionType, setSessionType] = useState<string>("");
  const [reason, setReason] = useState("");

  // هر بار باز شدن، از نوبت انتخابی پیش‌پر کن
  const [lastId, setLastId] = useState<string>("");
  if (row && row.id !== lastId) {
    setLastId(row.id);
    const parts = isoToLocalParts(row.scheduled_at);
    setDate(parts.date);
    setTime(parts.time);
    setDuration(row.duration_minutes ?? 45);
    setSessionType(row.session_type ?? "");
    setReason("");
    setError(null);
  }

  const m = useMutation({
    mutationFn: () =>
      updateAppointment(row!.id, {
        scheduled_at: new Date(`${date}T${time}:00`).toISOString(),
        duration_minutes: duration,
        ...(sessionType ? { session_type: sessionType } : {}),
        reschedule_reason: reason || null,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments-staff"] });
      onClose();
    },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Dialog open={row !== null} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>تغییر رزرو نوبت</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {row && (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              مشاور: {row.counselor_name ?? "—"} | مراجع: {row.applicant_name ?? "—"} |
              زمان فعلی: {formatJalaliDateTime(row.scheduled_at)}
            </Typography>
            <JalaliDateField label="تاریخ جدید نوبت" value={date} onChange={setDate} required />
            <TextField
              label="ساعت جدید (HH:MM)" placeholder="14:30" value={time}
              onChange={(e) => setTime(e.target.value)} size="small" slotProps={{ htmlInput: { dir: "ltr" } }}
            />
            <FormControl size="small">
              <InputLabel>مدت جلسه (دقیقه)</InputLabel>
              <Select label="مدت جلسه (دقیقه)" value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}>
                {DURATIONS.map((d) => (
                  <MenuItem key={d} value={d}>{d.toLocaleString("fa-IR")} دقیقه</MenuItem>
                ))}
              </Select>
            </FormControl>
            <FormControl size="small">
              <InputLabel>نوع جلسه</InputLabel>
              <Select label="نوع جلسه" value={sessionType}
                onChange={(e) => setSessionType(e.target.value)}>
                <MenuItem value="">— بدون تغییر —</MenuItem>
                {Object.entries(SESSION_TYPE_LABEL).map(([k, v]) => (
                  <MenuItem key={k} value={k}>{v}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              label="دلیل تغییر (ثبت در گزارش)" value={reason} multiline minRows={2}
              onChange={(e) => setReason(e.target.value)} size="small"
            />
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button variant="contained" disabled={!date || !time || m.isPending}
          onClick={() => m.mutate()}>
          {m.isPending ? "در حال ثبت…" : "ثبت تغییر رزرو"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function AppointmentsPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState<number>(10);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [rescheduleRow, setRescheduleRow] = useState<AppointmentRow | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["appointments-staff", page + 1, rpp, status, search],
    queryFn: () => fetchAppointments({
      status: status || undefined, search: search.trim() || undefined,
      page: page + 1, page_size: rpp,
    }),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) => updateAppointment(id, { status: next }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["appointments-staff"] });
      setError(null);
    },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Box>
      <Typography variant="h5" fontWeight={800} gutterBottom>نوبت‌ها</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        مدیریت نوبت‌های کل سامانه — تأیید وضعیت، تغییر رزرو (زمان/مدت/نوع جلسه) و لغو نوبت؛
        رزروهای سایت پس از تأیید در «درخواست‌های مشاوره» به پرونده و نوبت تبدیل می‌شوند.
      </Typography>
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      <TableToolbar
        search={search}
        onSearchChange={(v) => { setPage(0); setSearch(v); }}
        rowsPerPage={rpp}
        onRowsPerPageChange={(n) => { setPage(0); setRpp(n); }}
        searchPlaceholder="نام مشاور/مراجع، شماره پرونده…"
      >
        <FormControl size="small" sx={{ minWidth: 170 }}>
          <InputLabel>وضعیت نوبت</InputLabel>
          <Select label="وضعیت نوبت" value={status}
            onChange={(e) => { setPage(0); setStatus(e.target.value); }}>
            {STATUS_FILTERS.map((s) => (
              <MenuItem key={s.value} value={s.value}>{s.label}</MenuItem>
            ))}
          </Select>
        </FormControl>
      </TableToolbar>

      <TableContainer component={Paper} elevation={0} sx={{ border: "1px solid #eee", borderRadius: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ background: "linear-gradient(90deg,#BE185D,#F472B6)" }}>
              {["زمان و مدت", "مشاور", "مراجع", "پرونده", "نوع جلسه", "خدمت", "وضعیت", "عملیات"].map((h) => (
                <TableCell key={h} sx={{ color: "#fff", fontWeight: 700, whiteSpace: "nowrap" }}>{h}</TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={8} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {data?.items.length === 0 && !isLoading && (
              <TableRow><TableCell colSpan={8}>نوبتی یافت نشد.</TableCell></TableRow>
            )}
            {data?.items.map((row) => {
              const st = APPOINTMENT_STATUS_META[row.status] ?? { label: row.status, color: "default" as const };
              const isScheduled = row.status === "scheduled";
              return (
                <TableRow key={row.id} hover>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>
                    {formatJalaliDateTime(row.scheduled_at)}
                    {row.duration_minutes != null && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        {row.duration_minutes.toLocaleString("fa-IR")} دقیقه
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{row.counselor_name ?? "—"}</TableCell>
                  <TableCell>{row.applicant_name ?? "—"}</TableCell>
                  <TableCell>{row.case_number ?? "—"}</TableCell>
                  <TableCell>
                    {row.session_type
                      ? (SESSION_TYPE_LABEL[row.session_type] ?? row.session_type)
                      : "—"}
                  </TableCell>
                  <TableCell>{row.service_title ?? "—"}</TableCell>
                  <TableCell><Chip size="small" color={st.color} label={st.label} /></TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      {isScheduled && (
                        <>
                          <Button size="small" variant="contained" onClick={() => setRescheduleRow(row)}>
                            تغییر رزرو
                          </Button>
                          <Button size="small" color="success"
                            onClick={() => statusMutation.mutate({ id: row.id, next: "done" })}>
                            انجام شد
                          </Button>
                          <Button size="small" color="warning"
                            onClick={() => statusMutation.mutate({ id: row.id, next: "no_show" })}>
                            عدم حضور
                          </Button>
                          <Button size="small" color="error"
                            onClick={() => statusMutation.mutate({ id: row.id, next: "cancelled" })}>
                            لغو
                          </Button>
                        </>
                      )}
                      {!isScheduled && (
                        <Typography variant="caption" color="text.secondary">
                          نهایی‌شده — فقط مشاهده
                        </Typography>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TablePagination component="div" count={data?.total ?? 0} page={page}
          onPageChange={(_, p) => setPage(p)} rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setPage(0); setRpp(Number(e.target.value)); }}
          rowsPerPageOptions={[10, 20, 50, 100, 200]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count.toLocaleString("fa-IR")}`} />
      </TableContainer>

      <RescheduleDialog row={rescheduleRow} onClose={() => setRescheduleRow(null)} />
    </Box>
  );
}
