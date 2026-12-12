import {
  Alert, Button, Chip, CircularProgress, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ASSESSMENT_STATUS_META, fetchCounselorWorklist } from "../api/assessments";
import { TableToolbar, clientFilter } from "../components/TableToolbar";
import { formatJalaliDateTime } from "../utils/jalali";

export default function MyAssessmentsPage() {
  const navigate = useNavigate();
  const [error] = useState<string | null>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["worklist-counselor"],
    queryFn: fetchCounselorWorklist,
  });
  // فاز ۱۳۰ — جست‌وجو و تعداد سطرها
  const [tSearch, setTSearch] = useState("");
  const [tRpp, setTRpp] = useState<number>(10);
  const [tPage, setTPage] = useState(0);
  // فاز ۱۳۰ — فیلتر/صفحه‌بندی سمت کلاینت
  const tAll = data?.items ?? [];
  const tFiltered = clientFilter(tAll, tSearch, (r) => JSON.stringify(r));
  const tRows = tFiltered.slice(tPage * tRpp, (tPage + 1) * tRpp);

  return (
    <Stack spacing={2}>
      <Typography variant="h6" fontWeight={700}>ارزیابی‌های من (پیش‌نویس و برگشتی)</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      <TableToolbar
        search={tSearch}
        onSearchChange={(v) => { setTPage(0); setTSearch(v); }}
        rowsPerPage={tRpp}
        onRowsPerPageChange={(n) => { setTPage(0); setTRpp(n); }}
        searchLabel="جست‌وجوی ارزیابی"
        searchPlaceholder="شماره پرونده، نام متقاضی…"
      />
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>پرونده</TableCell>
              <TableCell>متقاضی</TableCell>
              <TableCell>نسخه</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>آخرین تغییر</TableCell>
              <TableCell>عملیات</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {!isLoading && tAll.length === 0 && (
              <TableRow><TableCell colSpan={6}>موردی وجود ندارد.</TableCell></TableRow>
            )}
            {!isLoading && tAll.length > 0 && tRows.length === 0 && (
              <TableRow><TableCell colSpan={6}>موردی یافت نشد.</TableCell></TableRow>
            )}
            {tRows.map((row) => {
              const st = ASSESSMENT_STATUS_META[row.status] ?? { label: row.status, color: "default" as const };
              return (
                <TableRow key={row.id}>
                  <TableCell>{row.case_number}</TableCell>
                  <TableCell>{row.applicant_name ?? "—"}</TableCell>
                  <TableCell>{row.version_no}</TableCell>
                  <TableCell><Chip size="small" color={st.color} label={st.label} /></TableCell>
                  <TableCell>
                    {row.updated_at ? formatJalaliDateTime(row.updated_at) : "—"}
                  </TableCell>
                  <TableCell>
                    <Button size="small" variant="outlined" onClick={() => navigate(`/assessments/${row.id}`)}>
                      باز کردن
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={tFiltered.length}
          page={tPage}
          onPageChange={(_, p) => setTPage(p)}
          rowsPerPage={tRpp}
          onRowsPerPageChange={(e) => { setTPage(0); setTRpp(Number(e.target.value)); }}
          rowsPerPageOptions={[10, 20, 50, 100, 200]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count}`}
        />
      </TableContainer>
    </Stack>
  );
}
