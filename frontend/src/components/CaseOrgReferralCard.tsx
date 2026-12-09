import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { errDetail } from "../api/client";
import {
  assignTestToCase, consumeVoucherRow, fetchCaseOrgVoucher, fetchCaseTestAssignments,
} from "../api/orgReferrals";
import { fetchPublicPsychTests } from "../api/psych";
import { formatJalali, formatJalaliDateTime } from "../utils/jalali";
import { Flash3DFlowPipeline, Bar3DChart } from "./three/Flash3DCharts";
import OrgVoucher3DFlow from "./ui3d/OrgVoucher3DFlow";

export default function CaseOrgReferralCard({ caseId }: { caseId: string }) {
  const qc = useQueryClient();
  const [assignOpen, setAssignOpen] = useState(false);
  const [consumeOpen, setConsumeOpen] = useState(false);
  const [selectedTestId, setSelectedTestId] = useState("");
  const [execMode, setExecMode] = useState<"in_clinic" | "online_link">("in_clinic");
  const [note, setNote] = useState("");
  const [consumeKind, setConsumeKind] = useState<"counseling" | "psych_test">("counseling");
  const [err, setErr] = useState<string | null>(null);

  const voucherQ = useQuery({
    queryKey: ["case-org-voucher", caseId],
    queryFn: () => fetchCaseOrgVoucher(caseId),
  });

  const assignQ = useQuery({
    queryKey: ["case-test-assignments", caseId],
    queryFn: () => fetchCaseTestAssignments(caseId),
  });

  const testsQ = useQuery({
    queryKey: ["public-psych-tests"],
    queryFn: fetchPublicPsychTests,
    enabled: assignOpen,
  });

  const voucher = voucherQ.data;
  const assignments = assignQ.data ?? [];

  const handleAssignTest = async () => {
    if (!selectedTestId) return;
    setErr(null);
    try {
      await assignTestToCase(caseId, {
        test_id: selectedTestId,
        voucher_id: voucher?.id ?? null,
        execution_mode: execMode,
        counselor_note: note.trim() || undefined,
      });
      setAssignOpen(false);
      setNote("");
      qc.invalidateQueries({ queryKey: ["case-test-assignments", caseId] });
    } catch (e) {
      setErr(errDetail(e));
    }
  };

  const handleConsumeRow = async () => {
    if (!voucher) return;
    setErr(null);
    try {
      await consumeVoucherRow(voucher.id, {
        service_kind: consumeKind,
        client_confirmed: true,
        note: note.trim() || undefined,
      });
      setConsumeOpen(false);
      setNote("");
      qc.invalidateQueries({ queryKey: ["case-org-voucher", caseId] });
    } catch (e) {
      setErr(errDetail(e));
    }
  };

  return (
    <Stack spacing={2.5}>
      {/* مسیر فلش سه‌بعدی فرآیند بالینی */}
      <Flash3DFlowPipeline
        title="نقشه راه سه‌بعدی فرآیند مشاوره و ارزیابی مراجع"
        steps={[
          { step: 1, title: "پذیرش و احراز هویت", subtitle: "ثبت پرونده و معرفی‌نامه", status: "done" },
          {
            step: 2,
            title: "اتاق مشاوره و شرح‌حال",
            subtitle: "مصاحبه بالینی و فرم ارزیابی",
            status: voucher && voucher.used_sessions > 0 ? "done" : "active",
          },
          {
            step: 3,
            title: "تجویز و اجرای آزمون",
            subtitle: `${assignments.length.toLocaleString("fa-IR")} آزمون تجویز شده`,
            status: assignments.some((a) => a.status === "completed")
              ? "done"
              : assignments.length > 0
              ? "active"
              : "pending",
          },
          {
            step: 4,
            title: "تفسیر و طرح درمان",
            subtitle: "تحلیل نیم‌رخ روان‌شناختی",
            status: assignments.some((a) => a.status === "completed") ? "active" : "pending",
          },
          {
            step: 5,
            title: "ثبت ردیف و جلسات آتی",
            subtitle: voucher ? `${voucher.used_sessions}/${voucher.max_sessions} جلسه` : "پیگیری مستمر",
            status: voucher && voucher.status === "completed" ? "done" : "pending",
          },
        ]}
      />

      {/* بخش ۱: تخصیص و اجرای آزمون‌های روان‌شناختی داخل اتاق مشاوره */}
      <Paper sx={{ p: 2, borderRadius: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={1.5}>
          <Typography variant="subtitle1" fontWeight={700}>
            تجویز و اجرای آزمون‌های روان‌شناختی (اتاق مشاوره)
          </Typography>
          <Button size="small" variant="contained" onClick={() => setAssignOpen(true)}>
            + تخصیص آزمون به مراجع
          </Button>
        </Box>
        {assignQ.isLoading ? <CircularProgress size={22} /> : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>عنوان آزمون</TableCell>
                  <TableCell>نحوه اجرا</TableCell>
                  <TableCell>وضعیت</TableCell>
                  <TableCell>نتیجه / نمره</TableCell>
                  <TableCell>زمان تجویز</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {assignments.length === 0 && (
                  <TableRow><TableCell colSpan={5}>آزمونی توسط مشاور تجویز نشده است.</TableCell></TableRow>
                )}
                {assignments.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>{a.test_title}</TableCell>
                    <TableCell>{a.execution_mode === "in_clinic" ? "تبلت/سیستم کلینیک" : "لینک آنلاین"}</TableCell>
                    <TableCell>
                      <Chip size="small" color={a.status === "completed" ? "success" : "warning"}
                        label={a.status === "completed" ? "تکمیل‌شده" : "در انتظار اجرا"} />
                    </TableCell>
                    <TableCell>{a.attempt_score !== null ? `${a.attempt_score} (${a.attempt_label})` : "—"}</TableCell>
                    <TableCell>{a.assigned_at ? formatJalaliDateTime(a.assigned_at) : "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>

      {/* بخش ۲: جدول ۱۰ جلسه معرفی‌نامه سازمانی + نمودار سه‌بعدی مصرف سقف */}
      {voucher && (
        <Stack spacing={2}>
          <Bar3DChart
            title="نمودار سه‌بعدی وضعیت مصرف سهمیه معرفی‌نامه سازمانی"
            items={[
              { label: "جلسات انجام‌شده", value: voucher.used_sessions, max: voucher.max_sessions, color: "#0d9488" },
              { label: "جلسات باقیمانده", value: voucher.remaining_sessions, max: voucher.max_sessions, color: "#0284c7" },
              { label: "آزمون انجام‌شده", value: voucher.used_tests, max: Math.max(1, voucher.max_tests), color: "#7c3aed" },
              { label: "آزمون باقیمانده", value: voucher.remaining_tests, max: Math.max(1, voucher.max_tests), color: "#d97706" },
            ]}
          />

          {/* فاز ۱۲۳ — مسیر گره‌ای سه‌بعدی جلسات (بند ۳.۲ سند بازطراحی) */}
          <Paper sx={{ p: 2, borderRadius: 3, border: "1px solid", borderColor: "divider", bgcolor: "rgba(255,255,255,.8)", backdropFilter: "blur(12px)" }}>
            <OrgVoucher3DFlow voucher={voucher} />
          </Paper>

          <Paper sx={{ p: 2, borderRadius: 3, border: "1px solid", borderColor: "primary.light" }}>
            <Box display="flex" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} mb={1.5}>
              <Box>
                <Typography variant="subtitle1" fontWeight={700}>
                  معرفی‌نامه سازمانی: {voucher.organization_name} — شماره {voucher.voucher_number}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  همکار: {voucher.employee_full_name} ({voucher.patient_relation_label}) |
                  سقف جلسه: {voucher.used_sessions} از {voucher.max_sessions} |
                  سقف آزمون: {voucher.used_tests} از {voucher.max_tests}
                </Typography>
              </Box>
              <Button size="small" variant="contained" color="success" onClick={() => setConsumeOpen(true)}>
                ثبت قطعی ردیف انجام‌شده (کسر از سقف)
              </Button>
            </Box>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>ردیف</TableCell>
                    <TableCell>نوع خدمت</TableCell>
                    <TableCell>تاریخ انجام</TableCell>
                    <TableCell>مشاور</TableCell>
                    <TableCell>تأیید طرفین</TableCell>
                    <TableCell>توضیحات</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {voucher.rows.length === 0 && (
                    <TableRow><TableCell colSpan={6}>هنوز جلسه‌ای در جدول این معرفی‌نامه ثبت قطعی نشده است.</TableCell></TableRow>
                  )}
                  {voucher.rows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>{r.row_number}</TableCell>
                      <TableCell>{r.service_kind === "counseling" ? "مشاوره تخصصی" : "آزمون روان‌شناختی"}</TableCell>
                      <TableCell>{formatJalali(r.service_date)}</TableCell>
                      <TableCell>{r.counselor_name ?? "—"}</TableCell>
                      <TableCell><Chip size="small" color="success" label="مشاور ✓ | مراجع ✓" /></TableCell>
                      <TableCell>{r.note ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Paper>
        </Stack>
      )}

      {/* دیالوگ تخصیص آزمون */}
      <Dialog open={assignOpen} onClose={() => setAssignOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>تجویز آزمون روان‌شناختی</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mt: 1 }}>{err}</Alert>}
          <Stack spacing={2} mt={1}>
            <TextField select label="انتخاب آزمون *" value={selectedTestId}
              onChange={(e) => setSelectedTestId(e.target.value)} fullWidth>
              {(testsQ.data ?? []).map((t) => (
                <MenuItem key={t.id} value={t.id}>{t.title}</MenuItem>
              ))}
            </TextField>
            <TextField select label="نحوه اجرا" value={execMode}
              onChange={(e) => setExecMode(e.target.value as "in_clinic" | "online_link")} fullWidth>
              <MenuItem value="in_clinic">اجرا روی تبلت/سیستم کلینیک</MenuItem>
              <MenuItem value="online_link">ارسال لینک در پنل مراجع</MenuItem>
            </TextField>
            <TextField label="توضیح بالینی مشاور" value={note} onChange={(e) => setNote(e.target.value)} multiline minRows={2} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignOpen(false)}>انصراف</Button>
          <Button variant="contained" onClick={handleAssignTest}>ثبت تجویز</Button>
        </DialogActions>
      </Dialog>

      {/* دیالوگ ثبت قطعی ردیف معرفی‌نامه */}
      <Dialog open={consumeOpen} onClose={() => setConsumeOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>ثبت قطعی ردیف معرفی‌نامه سازمانی</DialogTitle>
        <DialogContent>
          {err && <Alert severity="error" sx={{ mt: 1 }}>{err}</Alert>}
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            توجه: فقط در صورت حضور واقعی مراجع و اتمام جلسه یا آزمون ثبت کنید. در صورت عدم حضور یا لغو، ردیفی کسر نمی‌شود.
          </Typography>
          <Stack spacing={2} mt={2}>
            <TextField select label="نوع خدمت انجام‌شده" value={consumeKind}
              onChange={(e) => setConsumeKind(e.target.value as "counseling" | "psych_test")} fullWidth>
              <MenuItem value="counseling">جلسه مشاوره</MenuItem>
              <MenuItem value="psych_test">اجرای آزمون روان‌شناختی</MenuItem>
            </TextField>
            <TextField label="شرح/موضوع جلسه" value={note} onChange={(e) => setNote(e.target.value)} fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConsumeOpen(false)}>انصراف</Button>
          <Button variant="contained" color="success" onClick={handleConsumeRow}>تأیید و کسر از سقف</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
