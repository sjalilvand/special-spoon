import {
  Alert, Button, Chip, CircularProgress, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errDetail } from "../api/client";
import { CASE_STATUS_META } from "../api/cases";
import { fetchSupervisedCases } from "../api/supervisor";
import { TableToolbar, clientFilter } from "../components/TableToolbar";
import { formatJalali } from "../utils/jalali";

export default function SupervisorCasesPage() {
  const navigate = useNavigate();
  const { data, isLoading, error } = useQuery({
    queryKey: ["supervised-cases"],
    queryFn: fetchSupervisedCases,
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
      <Typography variant="h6" fontWeight={700}>پرونده‌های محدوده نظارت (بند ۹.۴)</Typography>
      {error && <Alert severity="error">{errDetail(error)}</Alert>}
      <TableToolbar
        search={tSearch}
        onSearchChange={(v) => { setTPage(0); setTSearch(v); }}
        rowsPerPage={tRpp}
        onRowsPerPageChange={(n) => { setTPage(0); setTRpp(n); }}
        searchLabel="جست‌وجوی پرونده"
        searchPlaceholder="شماره پرونده، نام متقاضی…"
      />
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>پرونده</TableCell>
              <TableCell>متقاضی</TableCell>
              <TableCell>مشاور</TableCell>
              <TableCell>تاریخ پذیرش</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>عملیات</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {!isLoading && tAll.length === 0 && (
              <TableRow><TableCell colSpan={6}>پرونده فعالی در محدوده نظارت وجود ندارد.</TableCell></TableRow>
            )}
            {!isLoading && tAll.length > 0 && tRows.length === 0 && (
              <TableRow><TableCell colSpan={6}>موردی یافت نشد.</TableCell></TableRow>
            )}
            {tRows.map((row) => {
              const st = CASE_STATUS_META[row.status] ?? { label: row.status, color: "default" as const };
              return (
                <TableRow key={row.id}>
                  <TableCell>{row.case_number}</TableCell>
                  <TableCell>{row.applicant_name}</TableCell>
                  <TableCell>{row.counselor_name ?? "—"}</TableCell>
                  <TableCell>{formatJalali(row.acceptance_date)}</TableCell>
                  <TableCell><Chip size="small" color={st.color} label={st.label} /></TableCell>
                  <TableCell>
                    <Button size="small" onClick={() => navigate(`/cases/${row.id}`)}>باز کردن</Button>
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
