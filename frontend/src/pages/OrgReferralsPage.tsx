import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TablePagination, TableRow, TextField, Typography,
} from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errDetail, apiClient } from "../api/client";
import { TableToolbar } from "../components/TableToolbar";
import { fetchCounselorOptions } from "../api/cases";
import {
  createOrgVoucher, fetchOrgVouchers, OrgVoucher, verifyAndBookVoucher, VOUCHER_STATUS_META,
} from "../api/orgReferrals";
import { formatJalali } from "../utils/jalali";
import { Flash3DFlowPipeline } from "../components/three/Flash3DCharts";
// فاز ۱۲۳ — نمودارهای سه‌بعدی سند بازطراحی: مسیر جلسات + چرخهٔ زندگی معرفی‌نامه
import OrgVoucher3DFlow from "../components/ui3d/OrgVoucher3DFlow";
import FlashFlowStepper from "../components/ui3d/FlashFlowStepper";
import type { FlowStep } from "../components/ui3d/FlashFlowStepper";

export default function OrgReferralsPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [rpp, setRpp] = useState<number>(10);
  const [cpage, setCpage] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [bookVoucher, setBookVoucher] = useState<OrgVoucher | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // فاز ۱۲۳ — ردیف جزئیات قابل‌باز شدن: نمودار سه‌بعدی جلسات هر معرفی‌نامه
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // چرخهٔ زندگی معرفی‌نامه — گام‌های فلش‌دار بر پایهٔ وضعیت فعلی
  const lifecycleSteps = (v: OrgVoucher): FlowStep[] => {
    const done = (arr: FlowStep[]) => arr;
    const base: FlowStep[] = [
      { title: "ثبت", hint: formatJalali(v.issue_date), status: "done" },
      { title: "دعوت مراجع", hint: v.sms_sent_at ? "پیامک ارسال شد" : "بدون پیامک", status: v.sms_sent_at ? "done" : "pending" },
      { title: "احراز و رزرو", status: v.case_id ? "done" : "pending" },
      {
        title: "جلسات",
        hint: `${v.used_sessions} از ${v.max_sessions}`,
        status: v.case_id
          ? (v.used_sessions >= v.max_sessions && v.max_sessions > 0 ? "done" : "active")
          : "pending",
      },
      {
        title: "تکمیل",
        status: (["completed", "settled"].includes(v.status) ? "done" : "pending"),
      },
    ];
    return done(base);
  };

  const [form, setForm] = useState<Record<string, string>>({
    patient_relation: "self",
    max_sessions: "10",
    max_tests: "2",
    issue_date: new Date().toISOString().slice(0, 10),
  });
  const [bookForm, setBookForm] = useState<Record<string, string>>({ duration_minutes: "45" });

  const vouchersQ = useQuery({
    queryKey: ["org-vouchers", q, status],
    queryFn: () => fetchOrgVouchers({ q: q || undefined, status: status || undefined }),
  });
  const allRows = vouchersQ.data?.items ?? [];
  const pagedRows = allRows.slice(cpage * rpp, (cpage + 1) * rpp);

  const orgsQ = useQuery({
    queryKey: ["organizations-list"],
    queryFn: async () => (await apiClient.get("/organizations")).data.items ?? [],
    enabled: createOpen,
  });

  const counselorsQ = useQuery({
    queryKey: ["counselor-options"],
    queryFn: fetchCounselorOptions,
    enabled: !!bookVoucher,
  });

  const handleCreate = async () => {
    setErr(null);
    try {
      await createOrgVoucher({
        ...form,
        max_sessions: Number(form.max_sessions || 10),
        max_tests: Number(form.max_tests || 2),
        send_welcome_sms: true,
      });
      setCreateOpen(false);
      qc.invalidateQueries({ queryKey: ["org-vouchers"] });
    } catch (e) {
      setErr(errDetail(e));
    }
  };

  const handleVerifyBook = async () => {
    if (!bookVoucher) return;
    setErr(null);
    try {
      const updated = await verifyAndBookVoucher(bookVoucher.id, {
        counselor_id: bookForm.counselor_id,
        scheduled_at: new Date(bookForm.scheduled_at).toISOString(),
        duration_minutes: Number(bookForm.duration_minutes || 45),
        location: bookForm.location || undefined,
      });
      setBookVoucher(null);
      qc.invalidateQueries({ queryKey: ["org-vouchers"] });
      if (updated.case_id) navigate(`/cases/${updated.case_id}`);
    } catch (e) {
      setErr(errDetail(e));
    }
  };

  return (
    <Stack spacing={2.5}>
      <Flash3DFlowPipeline
        title="چرخه هوشمند پذیرش معرفی‌نامه‌های سازمانی (بانک مسکن و سازمان‌های طرف قرارداد)"
        steps={[
          { step: 1, title: "ثبت معرفی‌نامه", subtitle: "صدور و ارسال پیامک خودکار", status: "done" },
          { step: 2, title: "هماهنگی تلفنی", subtitle: "تعیین نوبت بدون کسر جلسه", status: "done" },
          { step: 3, title: "احراز هویت حضوری", subtitle: "تشکیل پرونده بالینی", status: "active" },
          { step: 4, title: "انجام جلسه و آزمون", subtitle: "ثبت قطعی در جدول ۱۰ تایی", status: "pending" },
          { step: 5, title: "صورتحساب پایان ماه", subtitle: "تسویه مالی با سازمان", status: "pending" },
        ]}
      />

      <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
        <Typography variant="h6" fontWeight={700}>کارتابل معرفی‌نامه‌های سازمانی</Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap">
          <TextField size="small" select label="وضعیت" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 150 }}>
            <MenuItem value="">همه</MenuItem>
            {Object.entries(VOUCHER_STATUS_META).map(([k, v]) => (
              <MenuItem key={k} value={k}>{v.label}</MenuItem>
            ))}
          </TextField>
          <Button variant="contained" onClick={() => setCreateOpen(true)}>+ ثبت معرفی‌نامه جدید</Button>
        </Stack>
      </Box>

      {err && <Alert severity="error">{err}</Alert>}

      <TableToolbar search={q} onSearchChange={(v) => { setCpage(0); setQ(v); }} rowsPerPage={rpp} onRowsPerPageChange={(n) => { setCpage(0); setRpp(n); }} />

      <TableContainer component={Paper} sx={{ borderRadius: 3 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>شماره معرفی‌نامه</TableCell>
              <TableCell>سازمان</TableCell>
              <TableCell>همکار (کد ملی)</TableCell>
              <TableCell>مراجع (نسبت)</TableCell>
              <TableCell>موبایل</TableCell>
              <TableCell>سقف جلسات</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>عملیات پذیرش</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {vouchersQ.isLoading && (
              <TableRow><TableCell colSpan={8} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {pagedRows.map((v) => {
              const st = VOUCHER_STATUS_META[v.status] ?? { label: v.status, color: "default" as const };
              const expanded = expandedId === v.id;
              return (
                <TableRow
                  key={v.id}
                  hover
                  onClick={() => setExpandedId(expanded ? null : v.id)}
                  sx={{ cursor: "pointer", "& > *": { borderBottom: expanded ? "none" : undefined } }}
                >
                  <TableCell>
                    <strong>{v.voucher_number}</strong><br /><small>{formatJalali(v.issue_date)}</small>
                    <Typography variant="caption" display="block" sx={{ color: expanded ? "primary.main" : "text.secondary", fontWeight: expanded ? 700 : 400 }}>
                      {expanded ? "▲ بستن جزئیات" : "▼ نمایش مسیر جلسات"}
                    </Typography>
                  </TableCell>
                  <TableCell>{v.organization_name}</TableCell>
                  <TableCell>{v.employee_full_name}<br /><small>{v.employee_national_id}</small></TableCell>
                  <TableCell>{v.patient_full_name} ({v.patient_relation_label})</TableCell>
                  <TableCell>{v.patient_mobile}</TableCell>
                  <TableCell>{v.used_sessions} / {v.max_sessions}</TableCell>
                  <TableCell><Chip size="small" color={st.color} label={st.label} /></TableCell>
                  <TableCell onClick={(e) => e.stopPropagation()}>
                    <Stack direction="row" spacing={1}>
                      {!v.case_id && (
                        <Button size="small" variant="contained" onClick={() => setBookVoucher(v)}>
                          احراز هویت و رزرو نوبت
                        </Button>
                      )}
                      {v.case_id && (
                        <Button size="small" variant="outlined" onClick={() => navigate(`/cases/${v.case_id}`)}>
                          پرونده {v.case_number}
                        </Button>
                      )}
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
            {/* فاز ۱۲۳ — ردیف جزئیات: نمودار سه‌بعدی مسیر جلسات + چرخهٔ زندگی */}
            {vouchersQ.data?.items.filter((v) => v.id === expandedId).map((v) => (
              <TableRow key={v.id + "-detail"}>
                <TableCell colSpan={8} sx={{ bgcolor: "#F8FAFC", borderLeft: "3px solid", borderColor: "primary.main" }}>
                  <Stack spacing={1.5} py={1}>
                    <FlashFlowStepper title={`چرخهٔ زندگی معرفی‌نامه ${v.voucher_number}`} steps={lifecycleSteps(v)} />
                    <Paper variant="outlined" sx={{ p: 2, borderRadius: 3, bgcolor: "rgba(255,255,255,.8)", backdropFilter: "blur(12px)" }}>
                      <OrgVoucher3DFlow voucher={v} />
                    </Paper>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination component="div" count={allRows.length} page={cpage}
          onPageChange={(_, p) => setCpage(p)} rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setCpage(0); setRpp(Number(e.target.value)); }}
          rowsPerPageOptions={[10, 20, 50, 100, 200]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count}`} />
      </TableContainer>

      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>ثبت معرفی‌نامه سازمانی و ارسال پیامک به مراجع</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField select label="سازمان طرف قرارداد *" value={form.organization_id ?? ""}
              onChange={(e) => setForm({ ...form, organization_id: e.target.value })} fullWidth>
              {(orgsQ.data ?? []).map((o: { id: string; name: string }) => (
                <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>
              ))}
            </TextField>
            <TextField label="شماره معرفی‌نامه *" value={form.voucher_number ?? ""}
              onChange={(e) => setForm({ ...form, voucher_number: e.target.value })} fullWidth />
            <TextField label="نام و نام خانوادگی همکار شاغل *" value={form.employee_full_name ?? ""}
              onChange={(e) => setForm({ ...form, employee_full_name: e.target.value })} fullWidth />
            <TextField label="کد ملی همکار *" value={form.employee_national_id ?? ""}
              onChange={(e) => setForm({ ...form, employee_national_id: e.target.value })} fullWidth />
            <TextField select label="نسبت مراجع با همکار" value={form.patient_relation}
              onChange={(e) => setForm({ ...form, patient_relation: e.target.value })} fullWidth>
              <MenuItem value="self">خود همکار</MenuItem>
              <MenuItem value="spouse">همسر</MenuItem>
              <MenuItem value="child">فرزند</MenuItem>
              <MenuItem value="parent">والدین</MenuItem>
            </TextField>
            <TextField label="نام و نام خانوادگی مراجع *" value={form.patient_full_name ?? ""}
              onChange={(e) => setForm({ ...form, patient_full_name: e.target.value })} fullWidth />
            <TextField label="شماره موبایل مراجع (جهت ارسال پیامک) *" value={form.patient_mobile ?? ""}
              onChange={(e) => setForm({ ...form, patient_mobile: e.target.value })} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>انصراف</Button>
          <Button variant="contained" onClick={handleCreate}>ثبت و ارسال پیامک</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!bookVoucher} onClose={() => setBookVoucher(null)} maxWidth="xs" fullWidth>
        <DialogTitle>احراز هویت و تشکیل پرونده ({bookVoucher?.voucher_number})</DialogTitle>
        <DialogContent>
          <Stack spacing={2} mt={1}>
            <TextField select label="انتخاب مشاور *" value={bookForm.counselor_id ?? ""}
              onChange={(e) => setBookForm({ ...bookForm, counselor_id: e.target.value })} fullWidth>
              {(counselorsQ.data?.items ?? []).map((c) => (
                <MenuItem key={c.id} value={c.id}>{c.label}</MenuItem>
              ))}
            </TextField>
            <TextField label="زمان اولین جلسه *" type="datetime-local" value={bookForm.scheduled_at ?? ""}
              onChange={(e) => setBookForm({ ...bookForm, scheduled_at: e.target.value })} fullWidth />
            <TextField label="شعبه / اتاق مشاوره" value={bookForm.location ?? ""}
              onChange={(e) => setBookForm({ ...bookForm, location: e.target.value })} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBookVoucher(null)}>انصراف</Button>
          <Button variant="contained" onClick={handleVerifyBook}>تأیید و ورود به پرونده</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
