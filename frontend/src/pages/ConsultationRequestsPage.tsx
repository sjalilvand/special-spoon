import {
  Alert, Box, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControl, FormControlLabel, InputLabel, MenuItem,
  Paper, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead,
  TablePagination, TableRow, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { errDetail } from "../api/client";
import { useAuth } from "../auth/AuthContext";
import { readImpersonation } from "../auth/impersonation";
import {
  CONSULT_PAYMENT_META, CONSULT_STATUS_META, ORG_INTAKE_META, SESSION_TYPE_LABEL,
  createManualConsultationRequest,
  fetchConsultationRequests, updateConsultationRequest,
} from "../api/siteops";
import type { ConsultationRow } from "../api/siteops";
import { convertConsultationRequest } from "../api/referrals";
import { fetchCounselorOptions } from "../api/cases";
import type { OptionRow } from "../api/cases";
import { fetchServiceLocations } from "../api/people";
import { fetchIntakePolicy } from "../api/orgIntake";
import IntakeDialog from "../components/IntakeDialog";
import { useNavigate } from "react-router-dom";
import JalaliDateField from "../components/JalaliDateField";
import { formatJalaliDateTime } from "../utils/jalali";

const TOPICS = ["مشاوره فردی", "زوج‌درمانی", "مشاوره کودک و نوجوان", "درمان گروهی", "نوروفیدبک", "سایر"];
const SLOTS = ["صبح", "عصر", "هر زمان"];

export default function ConsultationRequestsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const roles = user?.roles ?? [];
  // فاز ۹۰ — مدیر سامانه هم می‌تواند درخواست ثبت کند و درخواست را به متقاضی/پرونده تبدیل کند
  const canCreate =
    roles.includes("ORG_MANAGER") || roles.includes("RECEPTION") || roles.includes("COUNSELOR")
    || roles.includes("SYSTEM_ADMIN");
  // فاز ۱۲۲ — «حالت مشاهده» (مشاهدهٔ سامانه با هویت کاربر دیگر): تغییرات ممنوع
  const isViewMode = !!readImpersonation();

  const [page, setPage] = useState(0);
  // فاز ۱۳۰ — تعداد سطرها: ۱۰/۲۰/۵۰/۱۰۰/۲۰۰ (پیش‌فرض ۱۰)
  const [rpp, setRpp] = useState<number>(10);
  const [status, setStatus] = useState("");
  // فاز ۹۰ — جست‌وجوی درخواست‌ها (نام/موبایل/موضوع/شهر/شمارهٔ پروندهٔ حاصل از تبدیل)
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [convertRow, setConvertRow] = useState<ConsultationRow | null>(null);
  const [followRow, setFollowRow] = useState<ConsultationRow | null>(null);
  const [intakeRow, setIntakeRow] = useState<ConsultationRow | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["consultations", page, status, search],
    queryFn: () => fetchConsultationRequests({ page: page + 1, page_size: rpp, status: status || undefined, search: search.trim() || undefined }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["consultations"] });

  // فاز ۱۳۰ — تأیید/رد سریع رزروهای سایت (بدون دیالوگ پیگیری)
  const quickAct = useMutation({
    mutationFn: ({ id, next }: { id: string; next: string }) =>
      updateConsultationRequest(id, { status: next }),
    onSuccess: () => { setError(null); invalidate(); },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Stack spacing={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h6" fontWeight={700}>درخواست‌های مشاوره</Typography>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          {/* فاز ۹۰ — جست‌وجو: نام، موبایل، موضوع، شهر یا شمارهٔ پروندهٔ حاصل از تبدیل */}
          <TextField
            size="small"
            label="جست‌وجو (نام، موبایل یا شمارهٔ پرونده)"
            value={search}
            onChange={(e) => { setPage(0); setSearch(e.target.value); }}
            sx={{ width: 300 }}
          />
          {canCreate && (
            <Button variant="contained" onClick={() => setCreateOpen(true)}>ثبت درخواست جدید</Button>
          )}
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>وضعیت</InputLabel>
            <Select value={status} label="وضعیت" onChange={(e) => { setPage(0); setStatus(e.target.value); }}>
              <MenuItem value="">همه</MenuItem>
              {Object.entries(CONSULT_STATUS_META).map(([k, v]) => (
                <MenuItem key={k} value={k}>{v.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>نام</TableCell>
              <TableCell>موبایل</TableCell>
              <TableCell>موضوع</TableCell>
              <TableCell>پذیرش</TableCell>
              <TableCell>تماس</TableCell>
              <TableCell>زمان ثبت</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>عملیات</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={8} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {data?.items.length === 0 && (
              <TableRow><TableCell colSpan={8}>درخواستی ثبت نشده است.</TableCell></TableRow>
            )}
            {data?.items.map((row) => {
              const m = CONSULT_STATUS_META[row.status] ?? { label: row.status, color: "default" as const };
              // فاز ۱۱۹ — P1-02: وضعیت‌های قابل تبدیل به پرونده (هم‌راستا با CONVERTIBLE بک‌اند)
              // فاز ۱۲۲ — در «حالت مشاهده» (impersonate) تبدیل ممکن نیست؛ دکمه غیرفعال تا ۴۰۳ گمراه‌کننده ندهد
              const canConvert = (["new", "in_review", "needs_info", "accepted", "assignment_pending"].includes(row.status)) && canCreate && !isViewMode;
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    {row.full_name}
                    {row.city && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        {row.city}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>{row.mobile}</TableCell>
                  <TableCell>
                    {/* فاز ۱۱۳ — نوع پذیرش و سازمان مبدأ برای شفافیت صف */}
                    <Chip size="small" variant="outlined"
                      color={ORG_INTAKE_META[row.intake_type ?? "open"]?.color ?? "default"}
                      label={ORG_INTAKE_META[row.intake_type ?? "open"]?.label ?? row.intake_type ?? "آزاد"} />
                    {row.organization_name && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        {row.organization_name}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {row.topic}
                    {/* فاز ۱۱۴ — نوع مشاوره انتخابی مراجع + مشاور انتخابی */}
                    {row.session_type && (
                      <Typography variant="caption" color="primary" display="block">
                        {SESSION_TYPE_LABEL[row.session_type] ?? row.session_type}
                      </Typography>
                    )}
                    {row.preferred_counselor_name && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        مشاور: {row.preferred_counselor_name}
                      </Typography>
                    )}
                    {row.referral_source && (
                      <Typography variant="caption" color="text.secondary" display="block">
                        via {row.referral_source}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" variant="outlined"
                      color={(row.contact_attempts ?? 0) > 0 ? "primary" : "default"}
                      label={`${(row.contact_attempts ?? 0).toLocaleString("fa-IR")} تماس`} />
                  </TableCell>
                  <TableCell>
                    {row.created_at ? formatJalaliDateTime(row.created_at) : "—"}
                    {row.preferred_start_at && (
                      <Typography variant="caption" color="primary" display="block">
                        🗓 نوبت درخواستی: {new Date(row.preferred_start_at.slice(0, 16)).toLocaleString("fa-IR")}
                      </Typography>
                    )}
                    {/* فاز ۶۹: وضعیت پرداخت آنلاین رزرو (زرین‌پال) */}
                    {row.payment_status && row.payment_status !== "not_required" && (
                      <Chip size="small" sx={{ mt: 0.5 }}
                        color={CONSULT_PAYMENT_META[row.payment_status]?.color ?? "default"}
                        label={CONSULT_PAYMENT_META[row.payment_status]?.label ?? row.payment_status} />
                    )}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" color={m.color} label={m.label} />
                    {/* فاز ۹۰ — پروندهٔ حاصل از تبدیل: با کلیک به جزئیات پرونده می‌رود */}
                    {row.case_id && row.case_number && (
                      <Chip
                        size="small" sx={{ mt: 0.5 }} color="primary" variant="outlined"
                        label={`پرونده ${row.case_number}`}
                        onClick={() => navigate(`/cases/${row.case_id}`)}
                      />
                    )}
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      {/* فاز ۱۳۰ — تأیید/رد سریع رزرو سایت */}
                      {["new", "in_review", "needs_info"].includes(row.status) && canCreate && !isViewMode && (
                        <>
                          <Button size="small" color="success" variant="outlined"
                            onClick={() => quickAct.mutate({ id: row.id, next: "accepted" })}>
                            تأیید
                          </Button>
                          <Button size="small" color="error"
                            onClick={() => {
                              if (window.confirm(`رد درخواست «${row.full_name}» مطمئن هستید؟`))
                                quickAct.mutate({ id: row.id, next: "declined" });
                            }}>
                            رد
                          </Button>
                        </>
                      )}
                      {canConvert && (
                        <Button size="small" variant="outlined" onClick={() => setConvertRow(row)}>
                          تبدیل
                        </Button>
                      )}
                      {/* فاز ۱۲۲ — در حالت مشاهده تبدیل مجاز نیست؛ راهنمای برگشت به حساب مدیر */}
                      {!canConvert && isViewMode && canCreate && (
                        <Typography variant="caption" color="text.secondary">
                          تبدیل در حالت مشاهده غیرفعال است
                        </Typography>
                      )}
                      <Button size="small" onClick={() => setFollowRow(row)}>پیگیری</Button>
                      <Button size="small" variant="outlined" onClick={() => setIntakeRow(row)}>
                        پرسشنامه پذیرش
                      </Button>
                      {/* فاز ۴۹ - B42: مانیتورینگ وضعیت این درخواست در فرایندها */}
                      <Button
                        size="small" title="مانیتورینگ فرایندهای این درخواست (B42)"
                        onClick={() =>
                          navigate(
                            `/process-monitoring?subject_type=consultation_request&subject_id=${row.id}&label=${encodeURIComponent(row.full_name ?? "")}`,
                          )
                        }
                      >
                        فرایند
                      </Button>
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
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count}`} />
      </TableContainer>

      <CreateManualDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        invalidate={invalidate}
        onError={setError}
      />
      <IntakeDialog row={intakeRow} onClose={() => setIntakeRow(null)} onError={setError} />
      <ConvertDialog
        row={convertRow}
        onClose={() => setConvertRow(null)}
        invalidate={invalidate}
        onError={setError}
      />
      <FollowUpDialog
        row={followRow}
        onClose={() => setFollowRow(null)}
        invalidate={invalidate}
        onError={setError}
      />
    </Stack>
  );
}

function CreateManualDialog({ open, onClose, invalidate, onError }: {
  open: boolean; onClose: () => void; invalidate: () => void; onError: (m: string) => void;
}) {
  const [form, setForm] = useState<Record<string, string>>({});
  const [preferredDate, setPreferredDate] = useState<string | undefined>(undefined);
  // فاز ۸۷ — نوع درخواست ثبت توسط پذیرش (حضوری/تلفنی/آنلاین)
  const [requestType, setRequestType] = useState("in_person");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (open) { setForm({}); setPreferredDate(undefined); setRequestType("in_person"); setFormError(null); setSuccess(null); }
  }, [open]);

  const set = (k: string) => (e: { target: { value: string } }) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await createManualConsultationRequest({
        full_name: form.full_name?.trim() || "",
        mobile: form.mobile?.trim() || "",
        topic: form.topic || "",
        preferred_date: preferredDate,
        request_type: requestType,
        preferred_slot: form.preferred_slot || undefined,
        city: form.city?.trim() || undefined,
        referral_source: form.referral_source?.trim() || undefined,
        message: form.message?.trim() || undefined,
        reception_note: form.reception_note?.trim() || undefined,
      });
      setSuccess("درخواست ثبت شد. از جدول قابل پیگیری و تبدیل است.");
      invalidate();
    } catch (err) {
      setFormError(errDetail(err));
      onError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>ثبت درخواست مشاوره (حضوری/تلفنی)</DialogTitle>
        <DialogContent>
          {success && (
            <Alert severity="success" sx={{ mt: 2 }}>
              {success}
              <Button size="small" sx={{ display: "block", mt: 1 }} onClick={onClose}>بستن</Button>
            </Alert>
          )}
          {formError && <Alert severity="error" sx={{ mt: 2 }}>{formError}</Alert>}
          {!success && (
            <Stack spacing={2} mt={2}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="نام و نام خانوادگی *" value={form.full_name ?? ""} onChange={set("full_name")} required fullWidth />
                <TextField label="موبایل * (09121234567)" value={form.mobile ?? ""} onChange={set("mobile")} required fullWidth />
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField select label="موضوع *" value={form.topic ?? ""} onChange={set("topic")} required fullWidth>
                  {TOPICS.map((t) => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                </TextField>
                <TextField select label="بازه ترجیحی" value={form.preferred_slot ?? ""} onChange={set("preferred_slot")} fullWidth>
                  <MenuItem value="">—</MenuItem>
                  {SLOTS.map((s) => <MenuItem key={s} value={s}>{s}</MenuItem>)}
                </TextField>
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2} alignItems="flex-end">
                <TextField select label="نوع درخواست" value={requestType}
                  onChange={(e) => setRequestType(e.target.value)} fullWidth>
                  <MenuItem value="in_person">حضوری</MenuItem>
                  <MenuItem value="phone">تلفنی</MenuItem>
                  <MenuItem value="online">آنلاین</MenuItem>
                </TextField>
                <Box sx={{ flexGrow: 1, width: "100%" }}>
                  <JalaliDateField
                    label="تاریخ ترجیحی تماس"
                    value={preferredDate}
                    onChange={(iso) => setPreferredDate(iso)}
                  />
                </Box>
              </Stack>
              <TextField label="نحوه آشنایی (اختیاری)" value={form.referral_source ?? ""} onChange={set("referral_source")} fullWidth />
              <TextField label="شهر (اختیاری)" value={form.city ?? ""} onChange={set("city")} fullWidth />
              <TextField label="توضیح مراجع (اختیاری)" value={form.message ?? ""} onChange={set("message")} multiline minRows={2} fullWidth />
              <TextField label="یادداشت پذیرش (اختیاری)" value={form.reception_note ?? ""} onChange={set("reception_note")} multiline minRows={2} fullWidth />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>بستن</Button>
          {!success && (
            <Button type="submit" variant="contained" disabled={busy}>
              {busy ? "در حال ثبت…" : "ثبت درخواست"}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}

function ConvertDialog({ row, onClose, invalidate, onError }: {
  row: ConsultationRow | null;
  onClose: () => void;
  invalidate: () => void;
  onError: (m: string) => void;
}) {
  const [createCase, setCreateCase] = useState(true);
  const [counselorId, setCounselorId] = useState("");
  const [serviceLocationId, setServiceLocationId] = useState("");
  // فاز ۱۱۴ — نوع مشاوره (حضوری/تلفنی/چت آنلاین) از انتخاب مراجع پیش‌فرض می‌شود
  const [sessionType, setSessionType] = useState<string>("");
  // فاز ۱۱۳ب — نوبت اولیه با تقویم شمسی + زمان جداگانه
  const [firstApptDate, setFirstApptDate] = useState<string | undefined>(undefined);
  const [firstApptTime, setFirstApptTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const { data: counselors } = useQuery({
    queryKey: ["counselor-options"],
    queryFn: fetchCounselorOptions,
    enabled: Boolean(row) && createCase,
  });
  const { data: locations } = useQuery({
    queryKey: ["locations"],
    queryFn: fetchServiceLocations,
    enabled: Boolean(row) && createCase,
  });
  // فاز ۱۱۳ب — دامنهٔ قرارداد سازمان: مشاوران و شعب مجاز برای تخصیص
  const { data: contractScope } = useQuery({
    queryKey: ["intake-policy", row?.organization_id ?? ""],
    queryFn: () => fetchIntakePolicy(row!.organization_id!),
    enabled: Boolean(row?.organization_id),
  });
  const contractCounselors = contractScope?.contract_counselors ?? [];
  const contractLocations = contractScope?.contract_locations ?? [];
  const counselorOptions: OptionRow[] = useMemo(() => {
    const all = counselors?.items ?? [];
    if (contractCounselors.length === 0) return all;
    const order = new Map(contractCounselors.map((c, i) => [c.id, i]));
    return all
      .filter((o) => order.has(o.id))
      .sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  }, [counselors, contractCounselors]);
  const locationOptions = useMemo(() => {
    const all = locations ?? [];
    if (contractLocations.length === 0) return all;
    const allow = new Set(contractLocations.map((l) => l.id));
    return all.filter((l) => allow.has(l.id));
  }, [locations, contractLocations]);

  useEffect(() => {
    if (row) {
      setCreateCase(true); setCounselorId(""); setServiceLocationId("");
      // فاز ۱۱۴ — مشاور انتخابی مراجع در سایت، پیش‌انتخاب می‌شود (لازم به انتخاب دوباره نیست)
      if (row.preferred_counselor_id) setCounselorId(row.preferred_counselor_id);
      setSessionType(row.session_type ?? "");
      // فاز ۱۱۳ب — پیش‌پرکردن نوبت اولیه از درخواست مراجع (تاریخ + ساعت جدا)
      setFirstApptDate(row.preferred_start_at ? row.preferred_start_at.slice(0, 10) : undefined);
      setFirstApptTime(row.preferred_start_at ? row.preferred_start_at.slice(11, 16) : "");
      setFormError(null); setSuccess(null);
    }
  }, [row]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row) return;
    setFormError(null);
    setBusy(true);
    try {
      const firstApptIso = firstApptDate
        ? `${firstApptDate}T${firstApptTime || "09:00"}`
        : undefined;
      const res = await convertConsultationRequest(row.id, {
        create_case: createCase,
        counselor_id: createCase && counselorId ? counselorId : undefined,
        service_location_id: createCase && serviceLocationId ? serviceLocationId : undefined,
        session_type: sessionType || undefined,
        first_appointment_at: createCase && counselorId && firstApptIso ? firstApptIso : undefined,
      });
      const parts = ["متقاضی " + (res.applicant_created ? "ایجاد" : "یافت") + " شد."];
      if (res.case_number) parts.push("پرونده " + res.case_number + " تشکیل شد.");
      if (res.first_appointment_created) parts.push("نوبت اولیه ثبت شد.");
      // فاز ۱۱۵ — حساب کاربری «کارتابل من» برای مراجع
      if (res.user_created) parts.push("حساب کاربری مراجع ساخته شد؛ لینک فعال‌سازی برای ارسال: " + res.activation_path);
      setSuccess(parts.join(" "));
      invalidate();
    } catch (err) {
      setFormError(errDetail(err));
      onError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={row !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>تبدیل به متقاضی</DialogTitle>
        <DialogContent>
          {success && (
            <Alert severity="success" sx={{ mt: 2 }}>
              {success}
              <Button size="small" sx={{ display: "block", mt: 1 }} onClick={onClose}>بستن</Button>
            </Alert>
          )}
          {formError && <Alert severity="error" sx={{ mt: 2 }}>{formError}</Alert>}
          {row && !success && (
            <Stack spacing={2} mt={2}>
              <Typography variant="body2" color="text.secondary">
                نام: <b>{row.full_name}</b> | موبایل: <b>{row.mobile}</b> | موضوع: <b>{row.topic}</b>
                {row.preferred_counselor_name && (
                  <> | مشاور انتخابی مراجع: <b>{row.preferred_counselor_name}</b></>
                )}
                {row.session_type && (
                  <> | نوع مشاوره مراجع: <b>{SESSION_TYPE_LABEL[row.session_type] ?? row.session_type}</b></>
                )}
              </Typography>
              {row.preferred_start_at && (
                <Alert severity="info">
                  نوبت درخواستی مراجع: {new Date(row.preferred_start_at.slice(0, 16)).toLocaleString("fa-IR")}
                  {" "}— در فیلد نوبت اولیه پیش‌پر شده است.
                </Alert>
              )}
              <FormControlLabel
                control={<Checkbox checked={createCase} onChange={(e) => setCreateCase(e.target.checked)} />}
                label="تشکیل پرونده جدید"
              />
              {createCase && (
                <>
                  <FormControl size="small" fullWidth>
                    <InputLabel>مشاور (اختیاری — تخصیص فوری)</InputLabel>
                    <Select value={counselorId} label="مشاور (اختیاری)"
                      onChange={(e) => setCounselorId(e.target.value)}>
                      <MenuItem value="">— بعداً تخصیص می‌شود —</MenuItem>
                      {/* فاز ۱۱۴ — اگر مشاورِ انتخابی مراجع در گزینه‌ها نیست (خطای شبکه)، خودش به‌عنوان گزینه می‌ماند */}
                      {row.preferred_counselor_id && !counselorOptions.some((o) => o.id === row.preferred_counselor_id) && (
                        <MenuItem value={row.preferred_counselor_id}>
                          {row.preferred_counselor_name ?? "مشاور انتخابی مراجع"}
                        </MenuItem>
                      )}
                      {counselorOptions.map((o: OptionRow) => (
                        <MenuItem key={o.id} value={o.id}>{o.label}</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  {row.organization_id && contractCounselors.length > 0 && (
                    <Typography variant="caption" color="text.secondary">
                      فقط مشاوران قرارداد «{contractScope?.contract_info?.title}» نشان داده می‌شود.
                    </Typography>
                  )}
                  <FormControl size="small" fullWidth>
                    <InputLabel>مرکز ارائه خدمت</InputLabel>
                    <Select value={serviceLocationId} label="مرکز ارائه خدمت"
                      onChange={(e) => setServiceLocationId(e.target.value)}>
                      <MenuItem value="">—</MenuItem>
                      {locationOptions.map((l) => (
                        <MenuItem key={l.id} value={l.id}>{l.title} ({l.code})</MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                  {row.organization_id && contractLocations.length > 0 && (
                    <Typography variant="caption" color="text.secondary">
                      شعب قرارداد: {contractLocations.map((l) => l.title).join("، ")}
                    </Typography>
                  )}
                  {/* فاز ۱۱۴ — نوع مشاوره: حضوری/تلفنی/چت آنلاین صوتی و تصویری */}
                  <FormControl size="small" fullWidth>
                    <InputLabel>نوع مشاوره</InputLabel>
                    <Select value={sessionType} label="نوع مشاوره"
                      onChange={(e) => setSessionType(e.target.value)}>
                      <MenuItem value="">— مطابق درخواست مراجع —</MenuItem>
                      <MenuItem value="in_person">حضوری</MenuItem>
                      <MenuItem value="phone">تلفنی</MenuItem>
                      <MenuItem value="online">چت آنلاین (صوتی و تصویری)</MenuItem>
                    </Select>
                  </FormControl>
                  {counselorId && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                      <JalaliDateField
                        label="نوبت اولیه (شمسی)"
                        value={firstApptDate}
                        onChange={(iso) => setFirstApptDate(iso)}
                      />
                      <TextField
                        label="ساعت"
                        type="time"
                        size="small"
                        dir="ltr"
                        value={firstApptTime}
                        onChange={(e) => setFirstApptTime(e.target.value)}
                        sx={{ width: 140 }}
                      />
                    </Stack>
                  )}
                </>
              )}
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>بستن</Button>
          {row && !success && (
            <Button type="submit" variant="contained" disabled={busy}>
              {busy ? "در حال تبدیل…" : "تبدیل"}
            </Button>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}

function FollowUpDialog({ row, onClose, invalidate, onError }: {
  row: ConsultationRow | null;
  onClose: () => void;
  invalidate: () => void;
  onError: (m: string) => void;
}) {
  const [status, setStatus] = useState("in_review");
  const [note, setNote] = useState("");
  const [addAttempt, setAddAttempt] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (row) {
      setStatus(row.status === "new" ? "in_review" : row.status);
      setNote(row.reception_note ?? "");
      setAddAttempt(false);
      setFormError(null);
    }
  }, [row]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!row) return;
    setFormError(null);
    setBusy(true);
    try {
      await updateConsultationRequest(row.id, {
        status,
        reception_note: note.trim() || undefined,
        add_contact_attempt: addAttempt,
      });
      invalidate();
      onClose();
    } catch (err) {
      setFormError(errDetail(err));
      onError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={row !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>پیگیری درخواست</DialogTitle>
        <DialogContent>
          {row && (
            <Typography variant="body2" color="text.secondary" mt={1}>
              {row.full_name} — {row.mobile} | تاکنون {(row.contact_attempts ?? 0).toLocaleString("fa-IR")} تماس
            </Typography>
          )}
          {formError && <Alert severity="error" sx={{ mt: 2 }}>{formError}</Alert>}
          <Stack spacing={2} mt={2}>
            <FormControl size="small" fullWidth>
              <InputLabel>وضعیت</InputLabel>
              <Select value={status} label="وضعیت" onChange={(e) => setStatus(e.target.value)}>
                {Object.entries(CONSULT_STATUS_META).map(([k, v]) => (
                  <MenuItem key={k} value={k}>{v.label}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <TextField
              label="یادداشت پیگیری پذیرش"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              multiline
              minRows={3}
              fullWidth
            />
            <FormControlLabel
              control={<Checkbox checked={addAttempt} onChange={(e) => setAddAttempt(e.target.checked)} />}
              label="یک تماس انجام‌شده ثبت شود (+۱)"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? "در حال ثبت…" : "ثبت پیگیری"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}