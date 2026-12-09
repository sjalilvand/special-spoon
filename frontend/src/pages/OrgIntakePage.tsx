// فاز ۱۱۲ — صفحهٔ پذیرش سازمانی: قواعد پذیرش، معرفی‌نامه‌ها، کنترل مدارک و گزارش خدمات
// بر پایهٔ سند فرایند ثبت درخواست پذیرش، رزرو نوبت و ارائه خدمات مشاوره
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
  Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { errDetail } from "../api/client";
import { fetchOrganizations } from "../api/organizations";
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
  fetchServiceRecords,
  fetchServiceReport,
  rejectReferral,
  saveIntakePolicy,
  verifyReferral,
} from "../api/orgIntake";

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

export default function OrgIntakePage() {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const [orgId, setOrgId] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [verifyTarget, setVerifyTarget] = useState<OrgReferral | null>(null);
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
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["intake-policy", orgId] }),
    onError: (e) => setError(errDetail(e)),
  });
  const createMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createReferral(orgId, payload),
    onSuccess: () => {
      setCreateOpen(false);
      queryClient.invalidateQueries({ queryKey: ["org-referrals", orgId] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const verifyMut = useMutation({
    mutationFn: ({ id, method, result, note }: { id: string; method: string; result: string; note?: string }) =>
      verifyReferral(id, { method, result, note }),
    onSuccess: () => {
      setVerifyTarget(null);
      queryClient.invalidateQueries({ queryKey: ["org-referrals", orgId] });
    },
    onError: (e) => setError(errDetail(e)),
  });
  const acceptMut = useMutation({
    mutationFn: (id: string) => acceptReferral(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["org-referrals", orgId] }),
    onError: (e) => setError(errDetail(e)),
  });
  const rejectMut = useMutation({
    mutationFn: (id: string) => rejectReferral(id, "رد توسط پذیرش"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["org-referrals", orgId] }),
    onError: (e) => setError(errDetail(e)),
  });
  const svcMut = useMutation({
    mutationFn: (payload: Record<string, unknown>) => createServiceRecord(orgId, payload),
    onSuccess: () => {
      setServiceOpen(false);
      queryClient.invalidateQueries({ queryKey: ["org-service-records", orgId] });
      queryClient.invalidateQueries({ queryKey: ["org-service-report", orgId] });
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

      {!orgId && <Alert severity="info">برای شروع، یک سازمان را انتخاب کنید.</Alert>}

      {orgId && (
        <Paper sx={{ borderBottom: 1, borderColor: "divider" }}>
          <Tabs value={tab} onChange={(_, v) => setTab(v)}>
            <Tab label="قواعد پذیرش" />
            <Tab label="معرفی‌نامه‌ها" />
            <Tab label="خدمات و گزارش" />
          </Tabs>
        </Paper>
      )}

      {orgId && tab === 0 && <PolicyTab policy={policyQ.data} saving={savePolicy.isPending} onSave={(p) => savePolicy.mutate(p)} />}

      {orgId && tab === 1 && (
        <Stack spacing={2}>
          <Box display="flex" gap={1} flexWrap="wrap">
            <TextField select size="small" label="وضعیت" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} sx={{ width: 220 }}>
              <MenuItem value="">همه</MenuItem>
              {Object.entries(REFERRAL_STATUS_META).map(([k, m]) => (
                <MenuItem key={k} value={k}>{m.label}</MenuItem>
              ))}
            </TextField>
            <Button variant="contained" onClick={() => setCreateOpen(true)}>ثبت معرفی‌نامه</Button>
          </Box>
          <ReferralsTable
            rows={referralsQ.data ?? []}
            loading={referralsQ.isLoading}
            onVerify={setVerifyTarget}
            onAccept={(r) => acceptMut.mutate(r.id)}
            onReject={(r) => rejectMut.mutate(r.id)}
          />
        </Stack>
      )}

      {orgId && tab === 2 && (
        <Stack spacing={2}>
          <ReportSummary report={reportQ.data} loading={reportQ.isLoading} />
          <Box>
            <Button variant="contained" onClick={() => setServiceOpen(true)}>ثبت خدمت ارائه‌شده</Button>
          </Box>
          <ServiceRecordsTable rows={serviceQ.data ?? []} loading={serviceQ.isLoading} />
        </Stack>
      )}

      {/* دیالوگ ثبت معرفی‌نامه */}
      <CreateReferralDialog
        open={createOpen}
        pending={createMut.isPending}
        onClose={() => setCreateOpen(false)}
        onSubmit={(payload) => createMut.mutate(payload)}
      />

      {/* دیالوگ کنترل مدارک */}
      <VerifyDialog
        target={verifyTarget}
        pending={verifyMut.isPending}
        onClose={() => setVerifyTarget(null)}
        onSubmit={(method, result, note) => verifyTarget && verifyMut.mutate({ id: verifyTarget.id, method, result, note })}
      />

      {/* دیالوگ ثبت خدمت */}
      <ServiceRecordDialog
        open={serviceOpen}
        pending={svcMut.isPending}
        orgName={org?.name ?? ""}
        onClose={() => setServiceOpen(false)}
        onSubmit={(payload) => svcMut.mutate(payload)}
      />
    </Stack>
  );
}

function PolicyTab({
  policy,
  saving,
  onSave,
}: {
  policy: IntakePolicy | undefined;
  saving: boolean;
  onSave: (p: Partial<IntakePolicy>) => void;
}) {
  const [method, setMethod] = useState<string>("");
  const [bookingRequired, setBookingRequired] = useState(true);
  const [requireIdCard, setRequireIdCard] = useState(true);
  const [requireSmsMatch, setRequireSmsMatch] = useState(false);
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
    setValidity(policy.referral_validity_days?.toString() ?? "");
    setSessionCap(policy.session_cap?.toString() ?? "");
    setNote(policy.note ?? "");
  }
  if (!policy) return <CircularProgress size={24} />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSave({
      referral_method: method,
      booking_required: bookingRequired,
      require_id_card: requireIdCard,
      require_sms_match: requireSmsMatch,
      referral_validity_days: validity ? Number(validity) : null,
      session_cap: sessionCap ? Number(sessionCap) : null,
      note: note || null,
    });
  };

  return (
    <Paper component="form" onSubmit={submit} sx={{ p: 3 }}>
      <Typography variant="subtitle1" fontWeight={700} gutterBottom>
        قواعد اختصاصی پذیرش این سازمان (بند ۱۰ سند)
      </Typography>
      <Stack spacing={2} sx={{ maxWidth: 640 }}>
        <TextField select size="small" label="روش معرفی" value={method} onChange={(e) => setMethod(e.target.value)}>
          <MenuItem value="paper">معرفی‌نامهٔ کاغذی</MenuItem>
          <MenuItem value="file">فایل الکترونیکی</MenuItem>
          <MenuItem value="list">فهرست معرفی‌شدگان</MenuItem>
          <MenuItem value="api">API</MenuItem>
        </TextField>
        <FormControlLabel control={<Switch checked={bookingRequired} onChange={(e) => setBookingRequired(e.target.checked)} />} label="الزام رزرو قبلی" />
        <FormControlLabel control={<Switch checked={requireIdCard} onChange={(e) => setRequireIdCard(e.target.checked)} />} label="کنترل کارت ملی (تطبیق نام و کد ملی) الزامی" />
        <FormControlLabel control={<Switch checked={requireSmsMatch} onChange={(e) => setRequireSmsMatch(e.target.checked)} />} label="تطبیق پیامک معرفی/تأیید الزامی" />
        <TextField size="small" type="number" label="اعتبار معرفی‌نامه (روز)" value={validity} onChange={(e) => setValidity(e.target.value)} />
        <TextField size="small" type="number" label="سقف جلسات هر دورهٔ خدمت" value={sessionCap} onChange={(e) => setSessionCap(e.target.value)} />
        <TextField size="small" multiline minRows={2} label="یادداشت" value={note} onChange={(e) => setNote(e.target.value)} />
        <Box>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? "در حال ذخیره…" : "ذخیرهٔ قواعد"}
          </Button>
        </Box>
      </Stack>
    </Paper>
  );
}

function ReferralsTable({
  rows,
  loading,
  onVerify,
  onAccept,
  onReject,
}: {
  rows: OrgReferral[];
  loading: boolean;
  onVerify: (r: OrgReferral) => void;
  onAccept: (r: OrgReferral) => void;
  onReject: (r: OrgReferral) => void;
}) {
  if (loading) return <CircularProgress size={24} />;
  if (rows.length === 0) return <Alert severity="info">معرفی‌نامه‌ای ثبت نشده است.</Alert>;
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
            <TableCell align="center">عملیات</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {rows.map((r) => {
            const meta = REFERRAL_STATUS_META[r.status] ?? { label: r.status, color: "default" as const };
            const actionable = !["accepted", "rejected", "cancelled"].includes(r.status);
            return (
              <TableRow key={r.id}>
                <TableCell dir="ltr">{r.referral_no}</TableCell>
                <TableCell>{r.applicant_name ?? "—"}</TableCell>
                <TableCell dir="ltr">{r.applicant_national_id ?? "—"}</TableCell>
                <TableCell dir="ltr">{r.applicant_mobile ?? "—"}</TableCell>
                <TableCell>{r.referral_date ?? "—"}</TableCell>
                <TableCell>{r.valid_until ?? "—"}</TableCell>
                <TableCell>
                  <Chip size="small" color={meta.color} label={meta.label} />
                </TableCell>
                <TableCell align="center">
                  <Stack direction="row" spacing={0.5} justifyContent="center" sx={{ flexWrap: "nowrap" }}>
                    {actionable && (
                      <Button size="small" onClick={() => onVerify(r)}>
                        کنترل مدارک
                      </Button>
                    )}
                    {r.status === "verified" && (
                      <Button size="small" variant="contained" color="success" onClick={() => onAccept(r)}>
                        تأیید پذیرش
                      </Button>
                    )}
                    {actionable && (
                      <Button size="small" color="warning" onClick={() => onReject(r)}>
                        رد
                      </Button>
                    )}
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

function CreateReferralDialog({
  open,
  pending,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [no, setNo] = useState("");
  const [nationalId, setNationalId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [mobile, setMobile] = useState("");
  const [refDate, setRefDate] = useState("");
  const [validUntil, setValidUntil] = useState("");

  const submit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit({
      referral_no: no,
      national_id: nationalId || null,
      first_name: firstName,
      last_name: lastName,
      mobile: mobile || null,
      referral_date: refDate || null,
      valid_until: validUntil || null,
    });
  };
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>ثبت معرفی‌نامهٔ سازمانی</DialogTitle>
      <form onSubmit={submit}>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField size="small" required label="شمارهٔ معرفی‌نامه" value={no} onChange={(e) => setNo(e.target.value)} />
            <TextField size="small" label="کد ملی (یافتن/ساخت متقاضی)" value={nationalId} onChange={(e) => setNationalId(e.target.value)} dir="ltr" />
            <TextField size="small" required label="نام" value={firstName} onChange={(e) => setFirstName(e.target.value)} />
            <TextField size="small" required label="نام خانوادگی" value={lastName} onChange={(e) => setLastName(e.target.value)} />
            <TextField size="small" label="موبایل" value={mobile} onChange={(e) => setMobile(e.target.value)} dir="ltr" />
            <TextField size="small" type="date" label="تاریخ معرفی‌نامه" value={refDate} onChange={(e) => setRefDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField size="small" type="date" label="اعتبار تا" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} InputLabelProps={{ shrink: true }} />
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

function VerifyDialog({
  target,
  pending,
  onClose,
  onSubmit,
}: {
  target: OrgReferral | null;
  pending: boolean;
  onClose: () => void;
  onSubmit: (method: string, result: string, note?: string) => void;
}) {
  const [method, setMethod] = useState("id_card");
  const [note, setNote] = useState("");
  return (
    <Dialog open={!!target} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>کنترل مدارک — {target?.referral_no}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select size="small" label="موضوع کنترل" value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(VERIFY_METHODS).map(([k, v]) => (
              <MenuItem key={k} value={k}>{v}</MenuItem>
            ))}
          </TextField>
          <TextField size="small" multiline minRows={2} label="توضیح نتیجهٔ تطبیق" value={note} onChange={(e) => setNote(e.target.value)} />
          <Typography variant="caption" color="text.secondary">
            بند ۶ـ۲ سند: در صورت مغایرت کد ملی یا مشخصات کلیدی، پذیرش سازمانی مسدود و به مدیر پذیرش ارجاع می‌شود.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button variant="contained" color="error" disabled={pending} onClick={() => onSubmit(method, "mismatch", note)}>
          ثبت مغایرت
        </Button>
        <Button variant="contained" color="success" disabled={pending} onClick={() => onSubmit(method, "match", note)}>
          ثبت تطبیق موفق
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function ServiceRecordsTable({ rows, loading }: { rows: ServiceRecord[]; loading: boolean }) {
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
            <TableCell>تاریخ</TableCell>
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
                <TableCell>{s.service_date}</TableCell>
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
  onClose,
  onSubmit,
}: {
  open: boolean;
  pending: boolean;
  orgName: string;
  onClose: () => void;
  onSubmit: (payload: Record<string, unknown>) => void;
}) {
  const [serviceDate, setServiceDate] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [sessionNo, setSessionNo] = useState("");
  const [duration, setDuration] = useState("");
  const [status, setStatus] = useState("done");
  const [note, setNote] = useState("");
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>ثبت خدمت ارائه‌شده — {orgName}</DialogTitle>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit({
            service_date: serviceDate,
            service_type: serviceType,
            session_no: sessionNo ? Number(sessionNo) : null,
            duration_min: duration ? Number(duration) : null,
            status,
            note: note || null,
          });
        }}
      >
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField size="small" required type="date" label="تاریخ خدمت" value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField size="small" required label="نوع خدمت" value={serviceType} onChange={(e) => setServiceType(e.target.value)} />
            <TextField size="small" type="number" label="شمارهٔ جلسه" value={sessionNo} onChange={(e) => setSessionNo(e.target.value)} />
            <TextField size="small" type="number" label="مدت (دقیقه)" value={duration} onChange={(e) => setDuration(e.target.value)} />
            <TextField select size="small" label="وضعیت" value={status} onChange={(e) => setStatus(e.target.value)}>
              <MenuItem value="done">انجام‌شده</MenuItem>
              <MenuItem value="cancelled">لغو شده</MenuItem>
              <MenuItem value="no_show">عدم مراجعه</MenuItem>
            </TextField>
            <TextField size="small" multiline minRows={2} label="یادداشت اداری (غیربالینی)" value={note} onChange={(e) => setNote(e.target.value)} />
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

function ReportSummary({ report, loading }: { report: ServiceReport | undefined; loading: boolean }) {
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
