import {
  Alert, Chip, CircularProgress, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TablePagination, TableRow, Typography,
} from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { errDetail } from "../api/client";
import { fetchAuditEvents } from "../api/reports";
import { TableToolbar, clientFilter } from "../components/TableToolbar";
import { formatJalaliDateTime } from "../utils/jalali";

export default function AuditEventsPage() {
  const [page, setPage] = useState(0);
  // فاز ۱۳۰ — تعداد سطرها: ۱۰/۲۰/۵۰/۱۰۰/۲۰۰ (پیش‌فرض ۱۰)
  const [rpp, setRpp] = useState<number>(10);
  // فاز ۱۳۰ — جست‌وجو (API رخدادها پارامتر search ندارد → فیلتر سمت کلاینت)
  const [search, setSearch] = useState("");
  const { data, isLoading, error } = useQuery({
    queryKey: ["audit-events", page, rpp],
    queryFn: () => fetchAuditEvents({ page: page + 1, page_size: rpp }),
  });
  // فاز ۱۳۰ — فیلتر سمت کلاینت روی همهٔ ستون‌های متنی ردیف‌ها
  const rows = clientFilter(data?.items ?? [], search, (r) => JSON.stringify(r));

  return (
    <Stack spacing={2}>
      <Typography variant="h6" fontWeight={700}>رخدادهای سامانه</Typography>
      {error && <Alert severity="error">{errDetail(error)}</Alert>}
      {/* فاز ۱۳۰ — جست‌وجو و تعداد سطرها */}
      <TableToolbar
        search={search}
        onSearchChange={(v) => { setPage(0); setSearch(v); }}
        rowsPerPage={rpp}
        onRowsPerPageChange={(n) => { setPage(0); setRpp(n); }}
        searchLabel="جست‌وجو (عامل، عملیات، موجودیت، IP)"
      />
      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>زمان</TableCell>
              <TableCell>عامل</TableCell>
              <TableCell>عملیات</TableCell>
              <TableCell>موجودیت</TableCell>
              <TableCell>نتیجه</TableCell>
              <TableCell>IP</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={6} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {data?.items.length === 0 && (
              <TableRow><TableCell colSpan={6}>رخدادی ثبت نشده است.</TableCell></TableRow>
            )}
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>{row.created_at ? formatJalaliDateTime(row.created_at) : "—"}</TableCell>
                <TableCell>{row.actor_name ?? "سیستم"}</TableCell>
                <TableCell>{row.action}</TableCell>
                <TableCell>
                  {row.entity_type ? `${row.entity_type}${row.entity_id ? ` (${row.entity_id.slice(0, 8)}…)` : ""}` : "—"}
                </TableCell>
                <TableCell>
                  <Chip size="small" color={row.result === "success" ? "success" : "error"}
                    label={row.result === "success" ? "موفق" : row.result} />
                </TableCell>
                <TableCell>{row.ip ?? "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <TablePagination component="div" count={rows.length} page={page}
          onPageChange={(_, p) => setPage(p)} rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setPage(0); setRpp(Number(e.target.value)); }}
          rowsPerPageOptions={[10, 20, 50, 100, 200]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count}`} />
      </TableContainer>
    </Stack>
  );
}
