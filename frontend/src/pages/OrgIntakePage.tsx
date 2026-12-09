// فاز ۱۱۲ — صفحهٔ پذیرش سازمانی: قواعد پذیرش، معرفی‌نامه‌ها، کنترل مدارک و گزارش خدمات
// فاز ۱۱۳ — فرایندپذیری: ویزارد مرحله‌ای، تاریخ شمسی، وضعیت نوبت/درخواست/خدمت مشخص،
// بارگذاری اسکن، شمارهٔ خودکار، آزمون‌های قرارداد و پیام‌های خطای معین
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Paper,
  Stack,
  Step,
  StepLabel,
  Stepper,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
  Autocomplete,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useMemo, useRef, useState } from "react";
import { errDetail } from "../api/client";
import { fetchOrganizations } from "../api/organizations";
import { APPOINTMENT_STATUS_META } from "../api/schedule";
import {
  IntakePolicy,
  OrgReferral,
  ServiceRecord,
  ServiceReport,
  acceptReferral,
  createReferral,
  createServiceRecord,
  fetchIntakePolicy,
  fetchOrgReferrals,
  fetchReferral,
  fetchServiceRecords,
  exportServiceRecordsXlsx,
  serviceLetterUrl,
  fetchServiceReport,
  rejectReferral,
  saveIntakePolicy,
  uploadReferralFile,
  verifyReferral,
} from "../api/orgIntake";
import { CONSULT_STATUS_META } from "../api/siteops";
import JalaliDateField from "../components/JalaliDateField";
import { formatJalali, formatJalaliDateTime } from "../utils/jalali";

const REFERRAL_STATUS_META: Record<string, { label: string; color: "default" | "info" | "warning" | "success" | "error" }> = {
  pending: { label: "در انتظار کنترل مدارک", color: "info" },
  verified: { label: "کنترل موفق", color: "warning" },
  mismatch: { label: "مغایرت مدارک", color: "error" },
  accepted: { label: "پذیرش نهایی", color: "success" },
  rejected: { label: "ردشده", color: "default" },
  cancelled: { label: "لغو شده", color: "default" },
};

const VERIFY_METHODS: Record<string, string> = {
  id_card: "کارت ملی",
  sms: "پیامک معرفی/تأیید",
  letter: "معرفی‌نامه",
};

const REFERRAL_METHOD_LABELS: Record<string, string> = {
  paper: "معرفی‌نامهٔ کاغذی",
  file: "فایل الکترونیکی",
  list: "فهرست معرفی‌شدگان",
  api: "API",
};

/** فاز ۱۱۳ — برچسب وضعیت نوبت در یک نگاه (بند ۸ سند) */
function bookingChip(r: OrgReferral): { label: string; color: "default" | "info" | "warning" | "success" | "error" } {
  if (!r.consultation_request_id) return { label: "درخواست مشاوره ساخته نشده", color: "default" };
  const cs = CONSULT_STATUS_META[r.consultation_status ?? ""];
  if (r.consultation_status === "converted") {
    const b = r.booking;
    if (b?.has_booking && b.status) {
      const m = APPOINTMENT_STATUS_META[b.status];
      return { label: `نوبت: ${m?.label ?? b.status}`, color: m?.color ?? "info" };
    }
    return { label: "پرونده ساخته شد — نوبت رزرو نشده", color: "warning" };
  }
  if (cs) return { label: `درخواست: ${cs.label}`, color: cs.color };
  return { label: "درخواست مشاوره در جریان", color: "info" };
}

/** فاز ۱۱۳ — برچسب اقدام بعدی به‌جای سه دکمهٔ مبهم (کاهش خطای کاربر) */
function nextActionLabel(r: OrgReferral): string | null {
  if (r.status === "pending") return "کنترل مدارک";
  if (r.status === "mismatch") return "کنترل مجدد پس از رفع مغایرت";
  if (r.status === "verified") return "تأیید پذیرش";
  if (r.status === "accepted") return "مشاهدهٔ گردش کار";
  return null;
}

const SERVICE_TYPE_PRESETS = [
  "مشاورهٔ فردی حضوری",
  "مشاورهٔ فردی تلفنی",
  "مشاورهٔ ویدئویی (آنلاین)",
  "آزمون روان‌شناسی",
  "تکمیل پرسشنامه",
  "جلسهٔ ارزیابی سازمانی",
];

const NATIONAL_ID_RE = /^\d{10}$/;
const MOBILE_RE = /^09\d{9}$/;

export default function OrgIntakePage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [orgId, setOrgId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [workflowId, setWorkflowId] = useState<string | null>(null);
  const [serviceOpen, setServiceOpen] = useState(false);

  const orgsQ = useQuery({ queryKey: ["organizations"], queryFn: fetchOrganizations });

  const policyQ = useQuery({
    queryKey: ["intake-policy", orgId],
    queryFn: () => fetchIntakePolicy(orgId),
    enabled: !!orgId,
  });
  const referralsQ = useQuery({
    queryKey: ["org-referrals", orgId, statusFilter],
    queryFn: () => fetchOrgReferrals(orgId, statusFilter),
    enabled: !!orgId,
  });
  const serviceQ = useQuery({
    queryKey: ["org-service-records", orgId],
    queryFn: () => fetchServiceRecords(orgId),
    enabled: !!orgId,
  });
  const reportQ = useQuery({
    queryKey: ["org-service-report", orgId],
    queryFn: () => fetchServiceReport(orgId),
    enabled: !!orgId,
  });

  const savePolicy = useMutation({
    mutationFn: (payload: Partial<IntakePolicy>) => saveIntakePolicy(orgId, payload),
    onSuccess: () => {
      setNotice("قواعد پذیرش ذخیره شد.");
      queryClient.invalidateQueries({ queryKey: ["intake-policy", orgId] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const createMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createReferral(orgId, payload),
    onSuccess: (r) => {
      setCreateOpen(false);
      setNotice(`معرفی‌نامهٔ ${r.referral_no} ثبت شد — مرحلهٔ بعد: بارگذاری اسکن و کنترل مدارک.`);
      queryClient.invalidateQueries({ queryKey: ["org-referrals", orgId] });
      queryClient.invalidateQueries({ queryKey: ["org-service-report", orgId] });
      setWorkflowId(r.id);
    },
    onError: (e) => setError(errDetail(e)),
  });
  const acceptMut = useMutation({
    mutationFn: (id: string) => acceptReferral(id),
    onSuccess: (r) => {
      setNotice(`پذیرش ${r.referral_no} نهایی شد — درخواست مشاوره ساخته/متصل شد.`);
      queryClient.invalidateQueries({ queryKey: ["org-referrals"] });
      queryClient.invalidateQueries({ queryKey: ["org-referral", r.id] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const rejectMut = useMutation({
    mutationFn: (id: string) => rejectReferral(id, "رد توسط پذیرش"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["org-referrals"] });
      queryClient.invalidateQueries({ queryKey: ["org-referral"] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const svcMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createServiceRecord(orgId, payload),
    onSuccess: () => {
      setServiceOpen(false);
      setNotice("رکورد خدمت ثبت شد.");
      queryClient.invalidateQueries({ queryKey: ["org-service-records", orgId] });
      queryClient.invalidateQueries({ queryKey: ["org-service-report", orgId] });
      queryClient.invalidateQueries({ queryKey: ["org-referral"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  const org = orgsQ.data?.find((o) => o.id === orgId);

  return (
    <Stack spacing={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h6" fontWeight={700}>پذیرش سازمانی</Typography>
        <TextField
          select
          size="small"
          label="سازمان"
          value={orgId}
          onChange={(e) => setOrgId(e.target.value)}
          sx={{ minWidth: 260 }}
        >
          {(orgsQ.data ?? []).map((o) => (
            <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>
          ))}
        </TextField>
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}
      {notice && <Alert severity="success" onClose={() => setNotice(null)}>{notice}</Alert>}

      {!orgId && <Alert severity="info">برای شروع، یک سازمان را انتخاب کنید.</Alert>}

      {orgId && (
        <Paper sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="قواعد پذیرش" />
            <Tab label="معرفی‌نامه‌ها (گردش کار)" />
            <Tab label="خدمات و گزارش" />
          </Tabs>
        </Paper>
      )}

      {orgId && tab === 0 && <PolicyTab policy={policyQ.data} loading={policyQ.isLoading} error={policyQ.error} saving={savePolicy.isPending} onSave={(p) => savePolicy.mutate(p)} onRetry={() => policyQ.refetch()} />}

      {orgId && tab === 1 && (
        <Stack spacing={2}>
          <Box display="flex" gap={1} flexWrap="wrap" alignItems="center">
            <TextField select size="small" label="وضعیت" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ width: 220 }}>
              <MenuItem value="">همه</MenuItem>
              {Object.entries(REFERRAL_STATUS_META).map(([k, m]) => (
                <MenuItem key={k} value={k}>{m.label}</MenuItem>
              ))}
            </TextField>
            <Button variant="contained" onClick={() => setCreateOpen(true)}>ثبت معرفی‌نامه</Button>
            <Typography variant="caption" color="text.secondary">
              فرایند: ثبت معرفی‌نامه ← اسکن ← کنترل مدارک ← تأیید پذیرش ← پرونده و نوبت ← ارائهٔ خدمت
            </Typography>
          </Box>
          {referralsQ.error && (
            <Alert severity="error" action={<Button size="small" onClick={() => referralsQ.refetch()}>تلاش دوباره</Button>}>
              {errDetail(referralsQ.error)}
            </Alert>
          )}
          <ReferralsTable
            rows={referralsQ.data ?? []}
            loading={referralsQ.isLoading}
            onOpenWorkflow={setWorkflowId}
            onAccept={(r) => acceptMut.mutate(r.id)}
          />
        </Stack>
      )}

      {orgId && tab === 2 && (
        <Stack spacing={2}>
          <ReportSummary report={reportQ.data} loading={reportQ.isLoading} error={reportQ.error} onRetry={() => reportQ.refetch()} />
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            <Button variant="contained" onClick={() => setServiceOpen(true)}>ثبت خدمت ارائه‌شده</Button>
            {/* فاز ۱۱۷ — خروجی اکسل و مکاتبهٔ اداری */}
            <Button variant="outlined" onClick={() => exportServiceRecordsXlsx(orgId)}>
              خروجی اکسل
            </Button>
            <Button variant="outlined" color="secondary"
              onClick={() => window.open(serviceLetterUrl(orgId), "_blank")}>
              مکاتبهٔ اداری
            </Button>
          </Box>
          <ServiceRecordsTable rows={serviceQ.data ?? []} loading={serviceQ.isLoading} error={serviceQ.error} onRetry={() => serviceQ.refetch()} />
        </Stack>
      )}

      {/* دیالوگ ثبت معرفی‌نامه */}
      <CreateReferralDialog
        open={createOpen}
        pending={createMut.isPending}
        orgName={org?.name ?? ""}
        policy={policyQ.data}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => createMut.mutate(payload)}
      />

      {/* دیالوگ گردش کار مرحله‌ای */}
      <WorkflowDialog
        referralId={workflowId}
        policy={policyQ.data}
        onClose={() => setWorkflowId(null)}
        onAccept={(id) => acceptMut.mutate(id)}
        onReject={(id) => rejectMut.mutate(id)}
        accepting={acceptMut.isPending}
      />

      {/* دیالوگ ثبت خدمت */}
      <ServiceRecordDialog
        open={serviceOpen}
        pending={svcMut.isPending}
        orgName={org?.name ?? ""}
        referrals={referralsQ.data ?? []}
        onClose={() => setServiceOpen(false)}
        onSubmit={(payload) => svcMut.mutate(payload)}
      />
    </Stack>
  );
}

/* ---------------------------------------------------------------- قواعد پذیرش */
function PolicyTab({
  policy,
  loading,
  error,
  saving,
  onSave,
  onRetry,
}: {
  policy: IntakePolicy | undefined;
  loading: boolean;
  error: unknown;
  saving: boolean;
  onSave: (p: Partial<IntakePolicy>) => void;
  onRetry: () => void;
}) {
  const [method, setMethod] = useState<string>("");
  const [bookingRequired, setBookingRequired] = useState(true);
  const [requireIdCard, setRequireIdCard] = useState(true);
  const [requireSmsMatch, setRequireSmsMatch] = useState(false);
  const [requireFile, setRequireFile] = useState(false);
  const [validity, setValidity] = useState<string>("");
  const [sessionCap, setSessionCap] = useState<string>("");
  const [note, setNote] = useState("");
  const [initializedFor, setInitializedFor] = useState("");

  if (policy && initializedFor !== policy.organization_id) {
    setInitializedFor(policy.organization_id);
    setMethod(policy.referral_method);
    setBookingRequired(policy.booking_required);
    setRequireIdCard(policy.require_id_card);
    setRequireSmsMatch(policy.require_sms_match);
    setRequireFile(policy.require_file);
    setValidity(policy.referral_validity_days?.toString() ?? "");
    setSessionCap(policy.session_cap?.toString() ?? "");
    setNote(policy.note ?? "");
  }
  if (error) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={onRetry}>تلاش دوباره</Button>}>
        {errDetail(error)}
      </Alert>
    );
  }
  if (loading || !policy) return <CircularProgress size={24} />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      referral_method: method,
      booking_required: bookingRequired,
      require_id_card: requireIdCard,
      require_sms_match: requireSmsMatch,
      require_file: requireFile,
      referral_validity_days: validity ? Number(validity) : null,
      session_cap: sessionCap ? Number(sessionCap) : null,
      note: note || null,
    });
  };

  return (
    <Stack spacing={2}>
      <Paper component="form" onSubmit={submit} sx={{ p: 3 }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>
          قواعد اختصاصی پذیرش این سازمان (بند ۱۰ سند)
        </Typography>
        <Stack spacing={2} sx={{ maxWidth: 640 }}>
          <TextField select size="small" label="روش معرفی" value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(REFERRAL_METHOD_LABELS).map(([k, v]) => (
              <MenuItem key={k} value={k}>{v}</MenuItem>
            ))}
          </TextField>
          <FormControlLabel control={<Switch checked={bookingRequired} onChange={(e) => setBookingRequired(e.target.checked)} />} label="الزام رزرو نوبت پیش از خدمت" />
          <FormControlLabel control={<Switch checked={requireIdCard} onChange={(e) => setRequireIdCard(e.target.checked)} />} label="کنترل کارت ملی (تطبیق نام و کد ملی) الزامی" />
          <FormControlLabel control={<Switch checked={requireSmsMatch} onChange={(e) => setRequireSmsMatch(e.target.checked)} />} label="تطبیق پیامک معرفی/تأیید الزامی" />
          <FormControlLabel control={<Switch checked={requireFile} onChange={(e) => setRequireFile(e.target.checked)} />} label="بارگذاری اسکن معرفی‌نامه پیش از تأیید پذیرش الزامی" />
          <TextField size="small" type="number" label="اعتبار معرفی‌نامه (روز) — خالی = بدون سقف" value={validity} onChange={(e) => setValidity(e.target.value)} />
          <TextField size="small" type="number" label="سقف جلسات هر دورهٔ خدمت (طبق قرارداد) — خالی = بدون سقف" value={sessionCap} onChange={(e) => setSessionCap(e.target.value)} />
          <TextField size="small" multiline minRows={2} label="یادداشت" value={note} onChange={(e) => setNote(e.target.value)} />
          <Box>
            <Button type="submit" variant="contained" disabled={saving}>
              {saving ? "در حال ذخیره…" : "ذخیرهٔ قواعد"}
            </Button>
          </Box>
        </Stack>
      </Paper>

      {/* فاز ۱۱۳ب — دامنهٔ قرارداد: آزمون‌های مجاز + مشاوران و شعب درگیر */}
      <Paper sx={{ p: 2 }}>
        <Typography variant="subtitle1" fontWeight={700} gutterBottom>
          آزمون‌ها، مشاوران و شعب مجاز بر پایهٔ قرارداد (بند ۸ سند)
        </Typography>
        {!policy.contract_info ? (
          <Alert severity="info" sx={{ mt: 1 }}>
            برای این سازمان هنوز قراردادی ثبت نشده است — از صفحهٔ «سازمان‌ها» قرارداد را ثبت کنید
            (با گزینهٔ «فعال‌سازی فوری» تا مجوزها بلافاصله اعمال شود).
          </Alert>
        ) : (
          <>
            {!policy.contract_info.is_active && (
              <Alert severity="warning" sx={{ mt: 1 }}>
                قرارداد «{policy.contract_info.title}» در وضعیت{" "}
                <b>{policy.contract_info.status === "draft" ? "پیش‌نویس" : policy.contract_info.status}</b> است —
                آزمون‌ها و دامنهٔ آن ثبت شده ولی هنوز اعمال نمی‌شود. از صفحهٔ «سازمان‌ها» → جدول قراردادها
                روی «فعال‌سازی» بزنید.
              </Alert>
            )}
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
              <Chip size="small" label={`قرارداد: ${policy.contract_info.title}`} />
              {policy.contract_info.is_active && <Chip size="small" color="success" label="فعال" />}
              {policy.contract_info.valid_to && (
                <Chip size="small" variant="outlined" label={`اعتبار تا: ${formatJalali(policy.contract_info.valid_to)}`} />
              )}
            </Stack>
            <Typography variant="subtitle2" sx={{ mt: 1.5, fontWeight: 700 }}>آزمون‌های مجاز</Typography>
            {policy.contract_tests && policy.contract_tests.length > 0 ? (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                {policy.contract_tests.map((t) => (
                  <Chip key={t.id} label={t.title} color="primary" variant="outlined" size="small" />
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">
                همهٔ آزمون‌ها باز است (در قرارداد فهرست آزمون محدود نشده).
              </Typography>
            )}
            <Typography variant="subtitle2" sx={{ mt: 1.5, fontWeight: 700 }}>مشاوران درگیر</Typography>
            {policy.contract_counselors && policy.contract_counselors.length > 0 ? (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                {policy.contract_counselors.map((c) => (
                  <Chip key={c.id} label={c.name} size="small" variant="outlined" />
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">همهٔ مشاوران مجازند.</Typography>
            )}
            <Typography variant="subtitle2" sx={{ mt: 1.5, fontWeight: 700 }}>شعب / مراکز ارائهٔ خدمت</Typography>
            {policy.contract_locations && policy.contract_locations.length > 0 ? (
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                {policy.contract_locations.map((l) => (
                  <Chip key={l.id} label={l.title} size="small" variant="outlined" />
                ))}
              </Stack>
            ) : (
              <Typography variant="body2" color="text.secondary">همهٔ شعب/مراکز مجازند.</Typography>
            )}
          </>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          در تخصیص مشاوره (تبدیل درخواست)، مشاور و مرکز خدمت از همین دامنهٔ قرارداد فیلتر می‌شود.
        </Typography>
      </Paper>
    </Stack>
  );
}

/* ---------------------------------------------------------------- جدول معرفی‌نامه‌ها */
function ReferralsTable({
  rows,
  loading,
  onOpenWorkflow,
  onAccept,
}: {
  rows: OrgReferral[];
  loading: boolean;
  onOpenWorkflow: (id: string) => void;
  onAccept: (r: OrgReferral) => void;
}) {
  if (loading) return <CircularProgress size={24} />;
  if (rows.length === 0) return <Alert severity="info">معرفی‌نامه‌ای ثبت نشده است — با «ثبت معرفی‌نامه» شروع کنید.</Alert>;
  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>شمارهٔ معرفی‌نامه</TableCell>
            <TableCell>متقاضی</TableCell>
            <TableCell>کد ملی</TableCell>
            <TableCell>موبایل</TableCell>
            <TableCell>تاریخ</TableCell>
            <TableCell>اعتبار تا</TableCell>
            <TableCell>وضعیت</TableCell>
            <TableCell>درخواست/نوبت</TableCell>
            <TableCell align="center">اقدام بعدی</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const meta = REFERRAL_STATUS_META[r.status] ?? { label: r.status, color: "default" as const };
            const action = nextActionLabel(r);
            const bk = bookingChip(r);
            return (
              <TableRow key={r.id} hover>
                <TableCell dir="ltr">
                  <Stack direction="row" spacing={0.5} alignItems="center">
                    <span>{r.referral_no}</span>
                    {r.has_file && <Tooltip title={`اسکن بارگذاری شده: ${r.file_name ?? ""} (اسکن امنیت: ${r.file_scan_status ?? "—"})`}><span>📎</span></Tooltip>}
                  </Stack>
                </TableCell>
                <TableCell>{r.applicant_name ?? "—"}</TableCell>
                <TableCell dir="ltr">{r.applicant_national_id ?? "—"}</TableCell>
                <TableCell dir="ltr">{r.applicant_mobile ?? "—"}</TableCell>
                <TableCell>{r.referral_date ? formatJalali(r.referral_date) : "—"}</TableCell>
                <TableCell>{r.valid_until ? formatJalali(r.valid_until) : "—"}</TableCell>
                <TableCell><Chip size="small" color={meta.color} label={meta.label} /></TableCell>
                <TableCell><Chip size="small" color={bk.color} label={bk.label} variant="outlined" /></TableCell>
                <TableCell align="center">
                  <Stack direction="row" spacing={0.5} justifyContent="center" sx={{ flexWrap: "nowrap" }}>
                    {action && r.status !== "verified" && (
                      <Button size="small" variant={r.status === "mismatch" ? "text" : "contained"} onClick={() => onOpenWorkflow(r.id)}>
                        {action}
                      </Button>
                    )}
                    {action && r.status === "verified" && (
                      <Button size="small" variant="contained" color="success" onClick={() => onAccept(r)}>
                        {action}
                      </Button>
                    )}
                    <Button size="small" onClick={() => onOpenWorkflow(r.id)}>
                      گردش کار
                    </Button>
                  </Stack>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

/* ---------------------------------------------------------------- ویزارد گردش کار */
const STEPS = ["ثبت معرفی‌نامه", "اسکن معرفی‌نامه", "کنترل مدارک", "تأیید پذیرش", "پرونده و نوبت", "ارائهٔ خدمت"];

function WorkflowDialog({
  referralId,
  policy,
  onClose,
  onAccept,
  onReject,
  accepting,
}: {
  referralId: string | null;
  policy: IntakePolicy | undefined;
  onClose: () => void;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  accepting: boolean;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [verifyMethod, setVerifyMethod] = useState("id_card");
  const [verifyNote, setVerifyNote] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  const detailQ = useQuery({
    queryKey: ["org-referral", referralId],
    queryFn: () => fetchReferral(referralId!),
    enabled: !!referralId,
  });
  const r = detailQ.data;

  const uploadMut = useMutation({
    mutationFn: (file: File) => uploadReferralFile(referralId!, file),
    onSuccess: () => {
      setError(null);
      queryClient.invalidateQueries({ queryKey: ["org-referral", referralId] });
      queryClient.invalidateQueries({ queryKey: ["org-referrals"] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const verifyMut = useMutation({
    mutationFn: (result: "match" | "mismatch") =>
      verifyReferral(referralId!, { method: verifyMethod, result, note: verifyNote || undefined }),
    onSuccess: () => {
      setError(null);
      setVerifyNote("");
      queryClient.invalidateQueries({ queryKey: ["org-referral", referralId] });
      queryClient.invalidateQueries({ queryKey: ["org-referrals"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  const activeStep = useMemo(() => {
    if (!r) return 0;
    if (r.status === "pending") return r.has_file ? 2 : 1;
    if (r.status === "verified") return 3;
    if (r.status === "accepted") return r.consultation_status === "converted" ? 5 : 4;
    if (r.status === "mismatch") return 2;
    return 2; // rejected/cancelled
  }, [r]);

  const canAccept = r?.status === "verified";
  const acceptBlockReason = useMemo(() => {
    if (!r || r.status !== "verified" || !policy) return null;
    const done = new Set((r.verifications ?? []).filter((v) => v.result === "match").map((v) => v.method));
    const missing: string[] = [];
    if (policy.require_id_card && !done.has("id_card")) missing.push("کنترل کارت ملی");
    if (policy.require_sms_match && !done.has("sms")) missing.push("تطبیق پیامک");
    if (policy.require_file && !r.has_file) missing.push("بارگذاری اسکن معرفی‌نامه");
    return missing.length ? `پیش از تأیید طبق قواعد سازمان لازم است: ${missing.join("، ")}` : null;
  }, [r, policy]);

  const closed = r && ["rejected", "cancelled"].includes(r.status);

  return (
    <Dialog open={!!referralId} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        گردش کار پذیرش {r ? `— ${r.referral_no}` : ""}
        {r && <Chip size="small" sx={{ mx: 1 }} color={REFERRAL_STATUS_META[r.status]?.color ?? "default"} label={REFERRAL_STATUS_META[r.status]?.label ?? r.status} />}
      </DialogTitle>
      <DialogContent dividers>
        {detailQ.isLoading && <CircularProgress size={24} />}
        {detailQ.error && (
          <Alert severity="error" action={<Button size="small" onClick={() => detailQ.refetch()}>تلاش دوباره</Button>}>
            {errDetail(detailQ.error)}
          </Alert>
        )}
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {r && (
          <Stack spacing={2}>
            <Alert severity="info" icon={false}>
              <b>گام بعدی:</b> {r.next_step ?? "—"}
            </Alert>
            <Stepper activeStep={activeStep} alternativeLabel>
              {STEPS.map((label, idx) => {
                const completed = idx < activeStep || r.status === "accepted";
                const isBlocked = r.status === "mismatch" && idx === 2;
                return (
                  <Step key={label} completed={completed}>
                    <StepLabel error={isBlocked}>{label}</StepLabel>
                  </Step>
                );
              })}
            </Stepper>
          </Stack>
        )}
        {r && (
          <Stack spacing={2} sx={{ mt: 2 }}>
            {/* مرحلهٔ ۱ — مشخصات ثبت‌شده */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۱) مشخصات معرفی‌نامه</Typography>
              <Typography variant="body2">
                متقاضی: <b>{r.applicant_name ?? "—"}</b> — کد ملی: <b dir="ltr">{r.applicant_national_id ?? "—"}</b> — موبایل: <b dir="ltr">{r.applicant_mobile ?? "—"}</b>
              </Typography>
              <Typography variant="body2">
                تاریخ معرفی‌نامه: {r.referral_date ? formatJalali(r.referral_date) : "—"} — اعتبار تا: {r.valid_until ? formatJalali(r.valid_until) : "—"}
              </Typography>
            </Paper>

            {/* مرحلهٔ ۲ — اسکن */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۲) اسکن معرفی‌نامه</Typography>
              {r.has_file ? (
                <Typography variant="body2" color="success.main">
                  📎 {r.file_name} — اسکن امنیت: {r.file_scan_status === "clean" ? "سالم" : r.file_scan_status ?? "—"}
                </Typography>
              ) : (
                <Typography variant="body2" color={policy?.require_file ? "error.main" : "text.secondary"}>
                  {policy?.require_file ? "طبق قواعد سازمان، بارگذاری اسکن الزامی است." : "اسکنی بارگذاری نشده (الزام نیست ولی برای مستندسازی توصیه می‌شود)."}
                </Typography>
              )}
              {!closed && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    hidden
                    accept="application/pdf,image/png,image/jpeg"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) uploadMut.mutate(f);
                      e.target.value = "";
                    }}
                  />
                  <Button size="small" sx={{ mt: 1 }} onClick={() => fileRef.current?.click()} disabled={uploadMut.isPending}>
                    {uploadMut.isPending ? "در حال بارگذاری…" : r.has_file ? "جایگزینی اسکن" : "بارگذاری اسکن (PDF/تصویر)"}
                  </Button>
                </>
              )}
            </Paper>

            {/* مرحلهٔ ۳ — کنترل مدارک */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۳) کنترل مدارک</Typography>
              {(r.verifications ?? []).length > 0 && (
                <Stack spacing={0.5} sx={{ mb: 1 }}>
                  {(r.verifications ?? []).map((v) => (
                    <Typography key={v.id} variant="caption">
                      {VERIFY_METHODS[v.method] ?? v.method} — {v.result === "match" ? "✅ تطبیق" : v.result === "mismatch" ? "❌ مغایرت" : "در انتظار"} {v.note ? `— ${v.note}` : ""} ({formatJalaliDateTime(v.checked_at)})
                    </Typography>
                  ))}
                </Stack>
              )}
              {!closed && (
                <Stack spacing={1}>
                  <TextField select size="small" label="موضوع کنترل" value={verifyMethod} onChange={(e) => setVerifyMethod(e.target.value)} sx={{ maxWidth: 280 }}>
                    {Object.entries(VERIFY_METHODS).map(([k, v]) => (
                      <MenuItem key={k} value={k}>{v}</MenuItem>
                    ))}
                  </TextField>
                  <TextField size="small" multiline minRows={2} label="توضیح نتیجهٔ تطبیق" value={verifyNote} onChange={(e) => setVerifyNote(e.target.value)} />
                  <Stack direction="row" spacing={1}>
                    <Button variant="contained" color="success" disabled={verifyMut.isPending} onClick={() => verifyMut.mutate("match")}>
                      ثبت تطبیق موفق
                    </Button>
                    <Button variant="contained" color="error" disabled={verifyMut.isPending} onClick={() => verifyMut.mutate("mismatch")}>
                      ثبت مغایرت
                    </Button>
                  </Stack>
                </Stack>
              )}
            </Paper>

            {/* مرحلهٔ ۴ — تأیید پذیرش */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۴) تأیید پذیرش</Typography>
              {closed ? (
                <Typography variant="body2" color="text.secondary">این معرفی‌نامه بسته شده است.</Typography>
              ) : r.status === "accepted" ? (
                <Typography variant="body2" color="success.main">
                  پذیرش نهایی شد ({r.accepted_at ? formatJalaliDateTime(r.accepted_at) : "—"}) — درخواست مشاوره ساخته/متصل شد.
                </Typography>
              ) : (
                <>
                  {acceptBlockReason && <Alert severity="warning" sx={{ mb: 1 }}>{acceptBlockReason}</Alert>}
                  <Stack direction="row" spacing={1}>
                    <Button variant="contained" color="success" disabled={!canAccept || !!acceptBlockReason || accepting} onClick={() => onAccept(r.id)}>
                      تأیید پذیرش و ساخت درخواست مشاوره
                    </Button>
                    <Button color="warning" disabled={accepting} onClick={() => onReject(r.id)}>
                      رد معرفی‌نامه
                    </Button>
                  </Stack>
                </>
              )}
            </Paper>

            {/* مرحلهٔ ۵ — پرونده و نوبت */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۵) پرونده و وضعیت نوبت</Typography>
              {r.consultation_request_id ? (
                <Stack spacing={0.5}>
                  <Typography variant="body2">
                    درخواست مشاوره: <Chip size="small" variant="outlined" color={CONSULT_STATUS_META[r.consultation_status ?? ""]?.color ?? "default"} label={CONSULT_STATUS_META[r.consultation_status ?? ""]?.label ?? r.consultation_status ?? "—"} />
                    {r.case_number && <> — پروندهٔ <b dir="ltr">{r.case_number}</b></>}
                  </Typography>
                  {(r.appointments ?? []).length > 0 ? (
                    (r.appointments ?? []).map((a) => {
                      const m = APPOINTMENT_STATUS_META[a.status];
                      return (
                        <Typography key={a.id} variant="body2">
                          نوبت: {a.scheduled_at ? formatJalaliDateTime(a.scheduled_at) : "—"} — <Chip size="small" color={m?.color ?? "info"} label={m?.label ?? a.status} /> {a.location ? `— محل: ${a.location}` : ""}
                        </Typography>
                      );
                    })
                  ) : (
                    <Typography variant="body2" color={r.consultation_status === "converted" ? "warning.main" : "text.secondary"}>
                      {r.consultation_status === "converted"
                        ? "پرونده ساخته شده ولی هنوز نوبتی رزرو نشده — از صفحهٔ پرونده نوبت ثبت کنید."
                        : "پس از تبدیل درخواست به پرونده، نوبت‌دهی از همان‌جا انجام می‌شود."}
                    </Typography>
                  )}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  هنوز درخواست مشاوره ساخته نشده — پس از «تأیید پذیرش» به‌طور خودکار ساخته می‌شود.
                </Typography>
              )}
            </Paper>

            {/* مرحلهٔ ۶ — خدمات */}
            <Paper variant="outlined" sx={{ p: 2 }}>
              <Typography variant="subtitle2" fontWeight={700}>۶) خدمات و آزمون‌های ارائه‌شده</Typography>
              {(r.services ?? []).length > 0 ? (
                <Stack spacing={0.5}>
                  {(r.services ?? []).map((s) => (
                    <Typography key={s.id} variant="body2">
                      {formatJalali(s.service_date)} — {s.service_type} {s.session_no ? `(جلسهٔ ${s.session_no})` : ""} — {s.status === "done" ? "انجام‌شده" : s.status === "cancelled" ? "لغو شده" : "عدم مراجعه"}
                    </Typography>
                  ))}
                </Stack>
              ) : (
                <Typography variant="body2" color="text.secondary">
                  هنوز خدمتی ثبت نشده است. پرسشنامه/آزمون‌های سازمان از طریق گفتگو (ارسال لینک آزمون/فرم) یا جلسات حضوری ارائه می‌شود و پس از هر جلسه از تب «خدمات و گزارش» رکورد ثبت کنید.
                </Typography>
              )}
            </Paper>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- ثبت معرفی‌نامه */
function CreateReferralDialog({
  open,
  pending,
  orgName,
  policy,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  orgName: string;
  policy: IntakePolicy | undefined;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [no, setNo] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobile, setMobile] = useState("");
  const [refDate, setRefDate] = useState<string | undefined>(undefined);
  const [validUntil, setValidUntil] = useState<string | undefined>(undefined);
  const [localError, setLocalError] = useState<string | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    if (nationalId && !NATIONAL_ID_RE.test(nationalId)) {
      setLocalError("کد ملی باید ۱۰ رقم باشد.");
      return;
    }
    if (mobile && !MOBILE_RE.test(mobile)) {
      setLocalError("موبایل باید با ۰۹ شروع شود و ۱۱ رقم باشد.");
      return;
    }
    onSubmit({
      referral_no: no.trim(),
      national_id: nationalId || null,
      first_name: firstName.trim(),
      last_name: lastName.trim(),
      mobile: mobile || null,
      referral_date: refDate || null,
      valid_until: validUntil || null,
    });
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>ثبت معرفی‌نامهٔ سازمانی — {orgName}</DialogTitle>
      <form onSubmit={submit}>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField
              size="small"
              label="شمارهٔ معرفی‌نامه (اختیاری)"
              value={no}
              onChange={(e) => setNo(e.target.value)}
              helperText="خالی بگذارید تا سامانه شمارهٔ یکتا بسازد (ORG-YYYYMM-XXXXXX)"
            />
            <TextField size="small" label="کد ملی" value={nationalId} onChange={(e) => setNationalId(e.target.value)} dir="ltr" helperText="۱۰ رقم — اگر قبلاً ثبت شده باشد همان متقاضی استفاده می‌شود (بدون فرد تکراری)" />
            <Stack direction="row" spacing={1}>
              <TextField size="small" required label="نام" value={firstName} onChange={(e) => setFirstName(e.target.value)} fullWidth />
              <TextField size="small" required label="نام خانوادگی" value={lastName} onChange={(e) => setLastName(e.target.value)} fullWidth />
            </Stack>
            <TextField size="small" label="موبایل (۰۹…)" value={mobile} onChange={(e) => setMobile(e.target.value)} dir="ltr" />
            <JalaliDateField label="تاریخ معرفی‌نامه (شمسی)" value={refDate} onChange={(iso) => setRefDate(iso)} />
            <JalaliDateField
              label={policy?.referral_validity_days ? `اعتبار تا (شمسی) — پیشنهاد: ${policy.referral_validity_days} روز پس از تاریخ معرفی‌نامه` : "اعتبار تا (شمسی)"}
              value={validUntil}
              onChange={(iso) => setValidUntil(iso)}
            />
            {localError && <Alert severity="warning">{localError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "در حال ثبت…" : "ثبت و ادامه"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- خدمات و گزارش */
function ServiceRecordsTable({
  rows,
  loading,
  error,
  onRetry,
}: {
  rows: ServiceRecord[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={onRetry}>تلاش دوباره</Button>}>
        {errDetail(error)}
      </Alert>
    );
  }
  if (loading) return <CircularProgress size={24} />;
  if (rows.length === 0) return <Alert severity="info">رکورد خدمتی ثبت نشده است.</Alert>;
  const statusMeta: Record<string, { label: string; color: "success" | "warning" | "error" }> = {
    done: { label: "انجام‌شده", color: "success" },
    cancelled: { label: "لغو شده", color: "warning" },
    no_show: { label: "عدم مراجعه", color: "error" },
  };
  return (
    <TableContainer component={Paper}>
      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>تاریخ (شمسی)</TableCell>
            <TableCell>گیرندهٔ خدمت</TableCell>
            <TableCell>کد ملی</TableCell>
            <TableCell>مشاور</TableCell>
            <TableCell>نوع خدمت</TableCell>
            <TableCell>شمارهٔ جلسه</TableCell>
            <TableCell>مدت (دقیقه)</TableCell>
            <TableCell>وضعیت</TableCell>
            <TableCell>یادداشت اداری</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((s) => {
            const meta = statusMeta[s.status] ?? { label: s.status, color: "warning" as const };
            return (
              <TableRow key={s.id}>
                <TableCell>{formatJalali(s.service_date)}</TableCell>
                <TableCell>{s.applicant_name || "—"}</TableCell>
                <TableCell>{s.applicant_national_id || "—"}</TableCell>
                <TableCell>{s.counselor_name || "—"}</TableCell>
                <TableCell>{s.service_type}</TableCell>
                <TableCell>{s.session_no ?? "—"}</TableCell>
                <TableCell>{s.duration_min ?? "—"}</TableCell>
                <TableCell><Chip size="small" color={meta.color} label={meta.label} /></TableCell>
                <TableCell>{s.note ?? "—"}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function ServiceRecordDialog({
  open,
  pending,
  orgName,
  referrals,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  orgName: string;
  referrals: OrgReferral[];
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [serviceDate, setServiceDate] = useState<string | undefined>(undefined);
  const [serviceType, setServiceType] = useState<string | null>(SERVICE_TYPE_PRESETS[0]);
  const [referralChoice, setReferralChoice] = useState<OrgReferral | null>(null);
  const [sessionNo, setSessionNo] = useState("");
  const [duration, setDuration] = useState("");
  const [status, setStatus] = useState("done");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>ثبت خدمت ارائه‌شده — {orgName}</DialogTitle>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          setLocalError(null);
          if (!serviceDate) {
            setLocalError("تاریخ خدمت را انتخاب کنید.");
            return;
          }
          const type = (serviceType ?? "").trim();
          if (!type) {
            setLocalError("نوع خدمت را مشخص کنید.");
            return;
          }
          onSubmit({
            service_date: serviceDate,
            service_type: type,
            referral_id: referralChoice?.id ?? null,
            applicant_id: referralChoice?.applicant_id ?? null,
            consultation_request_id: referralChoice?.consultation_request_id ?? null,
            session_no: sessionNo ? Number(sessionNo) : null,
            duration_min: duration ? Number(duration) : null,
            status,
            note: note || null,
          });
        }}
      >
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <JalaliDateField label="تاریخ خدمت (شمسی)" value={serviceDate} onChange={(iso) => setServiceDate(iso)} required />
            <Autocomplete
              freeSolo
              size="small"
              options={SERVICE_TYPE_PRESETS}
              value={serviceType}
              onChange={(_, v) => setServiceType(typeof v === "string" ? v : null)}
              renderInput={(params) => <TextField {...params} label="نوع خدمت (از فهرست یا تایپ آزاد)" />}
            />
            <Autocomplete
              size="small"
              options={referrals}
              value={referralChoice}
              getOptionLabel={(o) => `${o.referral_no} — ${o.applicant_name ?? ""}`}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, v) => setReferralChoice(v)}
              renderInput={(params) => <TextField {...params} label="معرفی‌نامهٔ مرتبط (اختیاری)" />}
            />
            <Stack direction="row" spacing={1}>
              <TextField size="small" type="number" label="شمارهٔ جلسه" value={sessionNo} onChange={(e) => setSessionNo(e.target.value)} fullWidth />
              <TextField size="small" type="number" label="مدت (دقیقه)" value={duration} onChange={(e) => setDuration(e.target.value)} fullWidth />
            </Stack>
            <TextField select size="small" label="وضعیت" value={status} onChange={(e) => setStatus(e.target.value)}>
              <MenuItem value="done">انجام‌شده</MenuItem>
              <MenuItem value="cancelled">لغو شده</MenuItem>
              <MenuItem value="no_show">عدم مراجعه</MenuItem>
            </TextField>
            <TextField size="small" multiline minRows={2} label="یادداشت اداری (غیربالینی)" value={note} onChange={(e) => setNote(e.target.value)} />
            {localError && <Alert severity="warning">{localError}</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "در حال ثبت…" : "ثبت"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

function ReportSummary({
  report,
  loading,
  error,
  onRetry,
}: {
  report: ServiceReport | undefined;
  loading: boolean;
  error: unknown;
  onRetry: () => void;
}) {
  if (error) {
    return (
      <Alert severity="error" action={<Button size="small" onClick={onRetry}>تلاش دوباره</Button>}>
        {errDetail(error)}
      </Alert>
    );
  }
  if (loading) return <CircularProgress size={24} />;
  if (!report) return null;
  return (
    <Paper sx={{ p: 2 }}>
      <Typography variant="subtitle1" fontWeight={700} gutterBottom>
        گزارش خدمات {report.organization.name} — فقط دادهٔ اداری (بند ۱۵ سند)
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
        <Chip label={`معرفی‌نامه‌ها: ${Object.values(report.referrals_by_status).reduce((a: number, b: number) => a + b, 0)}`} />
        {Object.entries(report.referrals_by_status).map(([k, v]) => (
          <Chip key={k} variant="outlined" size="small" label={`${REFERRAL_STATUS_META[k]?.label ?? k}: ${v}`} />
        ))}
        <Chip color="primary" variant="outlined" label={`جلسات انجام‌شده: ${report.completed_sessions}`} />
        <Chip label={`افراد تحت خدمت: ${report.distinct_recipients}`} />
      </Stack>
      <Typography variant="caption" color="text.secondary">{report.clinical_note}</Typography>
    </Paper>
  );
}
