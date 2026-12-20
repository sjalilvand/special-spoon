import {
  Alert, Avatar, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent,
  DialogTitle, FormControl, InputLabel, MenuItem, Paper, Select, Stack, Table, TableBody,
  TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useEffect, useRef, useState } from "react";
import { errDetail } from "../api/client";
import {
  createCounselor, downloadCounselorsTemplate, fetchCounselors, fetchProvinces,
  fetchServiceLocations, importCounselors, updateCounselor,
  addCounselorContract, exportCounselorsXlsx, fetchCounselorContracts,
  ensureCounselorAccount, backfillCounselorProvinces,
  compareCounselorsXlsx, exportCounselorsCompareXlsx,
} from "../api/people";
import type { Counselor, CounselorContract, CounselorImportResult, CounselorCompareResult, CounselorListFilters } from "../api/people";
import { addCredential, fetchCredentials } from "../api/catalog";
import type { CounselorCredential } from "../api/catalog";
import { uploadCounselorPhoto } from "../api/siteops";
import JalaliDateField from "../components/JalaliDateField";
import { TableToolbar } from "../components/TableToolbar";
import { Tooltip } from "@mui/material";
import { useNavigate } from "react-router-dom";
import { formatJalali } from "../utils/jalali";

const STATUS: Record<string, { label: string; color: "success" | "default" | "warning" }> = {
  active: { label: "فعال", color: "success" },
  inactive: { label: "غیرفعال", color: "default" },
  suspended: { label: "تعلیق", color: "warning" },
};

// فاز ۱۰۶ - COUN-04: رنگ چیپ هشدار انقضای مجوز بر اساس روز باقی‌مانده
function licenseChipColor(days: number): "error" | "warning" | "default" {
  if (days < 0 || days <= 7) return "error";
  if (days <= 30) return "warning";
  return "default";
}

// فاز ۴۹: گرید واکنش‌گرای یکسان برای همه فرم‌های دیالوگ — در عرض کم،
// فیلدها تک‌ستونه می‌شوند و هیچ فیلدی (از جمله تاریخ) از کادر بیرون نمی‌زند.
export function FormGrid({ children, cols = 2 }: { children: React.ReactNode; cols?: 1 | 2 }) {
  return (
    <Box
      display="grid"
      gap={2}
      gridTemplateColumns={cols === 1 ? { xs: "1fr" } : { xs: "1fr", sm: "1fr 1fr" }}
      sx={{ "& > .full": { gridColumn: "1 / -1" } }}
    >
      {children}
    </Box>
  );
}

export default function CounselorsPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(0);
  // فاز ۱۳۰ — تعداد سطرها: ۱۰/۲۰/۵۰/۱۰۰/۲۰۰ (پیش‌فرض ۱۰)
  const [rpp, setRpp] = useState<number>(10);
  // فاز ۱۳۱ — مشاور هدف دیالوگ «فعال‌سازی رزرو»
  const [bookableFor, setBookableFor] = useState<Counselor | null>(null);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [credentialsFor, setCredentialsFor] = useState<Counselor | null>(null);
  const [photoFor, setPhotoFor] = useState<Counselor | null>(null);
  const [contractsFor, setContractsFor] = useState<Counselor | null>(null);
  const [importResult, setImportResult] = useState<CounselorImportResult | null>(null);
  // فاز ۱۲۶ — دیالوگ ویرایش مشاور (خواستهٔ ۴ کارفرما) + دکمهٔ اصلاح استان‌ها
  const [editFor, setEditFor] = useState<Counselor | null>(null);
  // فاز ۱۳۲ — فیلترهای ستونی + مقایسهٔ اکسل
  const [filters, setFilters] = useState<CounselorListFilters>({});
  const [debounced, setDebounced] = useState<CounselorListFilters>({});
  const [compareOpen, setCompareOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // فیلتر استانِ نوار فیلتر (همان فهرست مقاوم سه‌لایه)
  const { data: provinces } = useQuery({ queryKey: ["provinces"], queryFn: fetchProvinces, retry: 1, staleTime: 5 * 60_000 });

  // اِمالغ ۳۵۰ms روی فیلترهای متنی — هر تایپ یک درخواست نیست
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced((prev) => (JSON.stringify(prev) === JSON.stringify(filters) ? prev : filters));
      setPage(0);
    }, 350);
    return () => clearTimeout(t);
  }, [filters]);

  const { data, isLoading } = useQuery({
    queryKey: ["counselors", page, search, rpp, debounced],
    queryFn: () => fetchCounselors({ page: page + 1, page_size: rpp, search: search || undefined, ...debounced }),
  });

  const doImport = useMutation({
    mutationFn: (file: File) => importCounselors(file),
    onSuccess: (res) => {
      setImportResult(res);
      queryClient.invalidateQueries({ queryKey: ["counselors"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  const onPickFile = (f: File | null) => {
    if (!f) return;
    if (!f.name.toLowerCase().endsWith(".xlsx")) {
      setError("فقط فایل اکسل (xlsx.) پذیرفته می‌شود");
      return;
    }
    doImport.mutate(f);
  };

  const toggleStatus = useMutation({
    mutationFn: (row: Counselor) =>
      updateCounselor(row.id, { status: row.status === "active" ? "inactive" : "active" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["counselors"] }),
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۱۲۶ — اصلاح گروهی استان مشاورانِ بدون استان (از شعبهٔ متصل)
  const doBackfill = useMutation({
    mutationFn: () => backfillCounselorProvinces(),
    onSuccess: (res) => {
      setError(null);
      window.alert(`استان ${res.fixed} مشاور از شعبهٔ متصل پر شد (${res.checked} رکورد بررسی شد).`);
      queryClient.invalidateQueries({ queryKey: ["counselors"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۱۲۶ — ایجاد حساب برای مشاورِ بی‌حساب (خواستهٔ ۳ کارفرما)
  const doEnsureAccount = useMutation({
    mutationFn: (row: Counselor) => ensureCounselorAccount(row.id),
    onSuccess: (res) => {
      setError(null);
      window.alert(`حساب کاربری آماده شد — نام کاربری: ${res.username}`);
      queryClient.invalidateQueries({ queryKey: ["counselors"] });
    },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Stack spacing={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2} flexWrap="wrap">
        <Typography variant="h6" fontWeight={700}>مشاوران</Typography>
        <Stack direction="row" spacing={1} alignItems="center">
          <Button variant="outlined" onClick={() => downloadCounselorsTemplate().catch((e) => setError(errDetail(e)))}>
            دریافت قالب اکسل
          </Button>
          {/* فاز ۱۰۶ - COUN-05: خروجی اکسل فهرست مشاوران (بند ۲-۳ گ۱۱ سند) */}
          <Button variant="outlined" color="success"
            onClick={() => exportCounselorsXlsx({ ...debounced, search: search || undefined }).catch((e) => setError(errDetail(e)))}>
            خروجی اکسل
          </Button>
          {/* فاز ۱۳۲ — مقایسهٔ فایل اکسل کارفرما با فهرست سیستم */}
          <Button variant="outlined" color="info" onClick={() => setCompareOpen(true)}>
            مقایسه با اکسل
          </Button>
          <Button variant="outlined" color="secondary" disabled={doImport.isPending}
            onClick={() => fileRef.current?.click()}>
            {doImport.isPending ? "در حال بارگذاری…" : "بارگذاری فایل مشاوران"}
          </Button>
          <input ref={fileRef} type="file" accept=".xlsx" hidden
            onChange={(e) => { onPickFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
          {/* فاز ۱۲۶ — پرکردن استان رکوردهای بدون استان از شعبهٔ متصل */}
          <Button variant="outlined" color="warning" disabled={doBackfill.isPending}
            onClick={() => doBackfill.mutate()}>
            {doBackfill.isPending ? "در حال اصلاح…" : "اصلاح استان‌ها"}
          </Button>
          <Button variant="contained" onClick={() => setOpen(true)}>مشاور جدید</Button>
        </Stack>
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      {/* فاز ۱۳۰ — جست‌وجو و تعداد سطرها */}
      <TableToolbar
        search={search}
        onSearchChange={(v) => { setPage(0); setSearch(v); }}
        rowsPerPage={rpp}
        onRowsPerPageChange={(n) => { setPage(0); setRpp(n); }}
        searchLabel="جست‌وجو (کد یا نام)"
      />

      {/* فاز ۱۳۲ — فیلترهای ستونی؛ خروجی اکسل دقیقاً همین ردیف‌های فیلترشده را می‌دهد */}
      <Paper variant="outlined" sx={{ p: 1.5 }}>
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" alignItems="center">
          <TextField size="small" label="نام" sx={{ minWidth: 130 }} value={filters.name ?? ""}
            onChange={(e) => setFilters((f) => ({ ...f, name: e.target.value }))} />
          <TextField size="small" label="کد ملی" sx={{ minWidth: 125 }} value={filters.national_id ?? ""}
            onChange={(e) => setFilters((f) => ({ ...f, national_id: e.target.value }))} />
          <TextField size="small" label="موبایل" sx={{ minWidth: 125 }} value={filters.mobile ?? ""}
            onChange={(e) => setFilters((f) => ({ ...f, mobile: e.target.value }))} />
          <FormControl size="small" sx={{ minWidth: 150 }}>
            <InputLabel>استان</InputLabel>
            <Select label="استان" value={filters.province_code ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, province_code: e.target.value }))}>
              <MenuItem value="">همهٔ استان‌ها</MenuItem>
              {(provinces ?? []).map((p) => (
                <MenuItem key={p.code} value={p.code}>{p.name} ({p.code})</MenuItem>
              ))}
            </Select>
          </FormControl>
          <TextField size="small" label="رتبهٔ حرفه‌ای" sx={{ minWidth: 130 }} value={filters.rank ?? ""}
            onChange={(e) => setFilters((f) => ({ ...f, rank: e.target.value }))} />
          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>وضعیت</InputLabel>
            <Select label="وضعیت" value={filters.status ?? ""}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))}>
              <MenuItem value="">همه</MenuItem>
              {Object.entries(STATUS).map(([k, v]) => (
                <MenuItem key={k} value={k}>{v.label}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <Button size="small" onClick={() => { setFilters({}); setSearch(""); }}>
            حذف فیلترها
          </Button>
          <Typography variant="caption" sx={{ color: "text.secondary", alignSelf: "center" }}>
            {data ? `${data.total} ردیف` : ""}
          </Typography>
        </Stack>
      </Paper>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>عکس</TableCell>
              <TableCell>کد</TableCell>
              <TableCell>نام</TableCell>
              <TableCell>استان</TableCell>
              <TableCell>تخصص</TableCell>
              <TableCell>شماره مجوز</TableCell>
              {/* فاز ۱۰۶ - COUN-04: هشدار انقضای مجوز */}
              <TableCell>انقضای مجوز</TableCell>
              <TableCell>محل خدمت</TableCell>
              <TableCell>ظرفیت</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>صلاحیت رزرو (B05)</TableCell>
              <TableCell>حساب</TableCell>
              <TableCell align="left">عملیات</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow><TableCell colSpan={13} align="center"><CircularProgress size={24} /></TableCell></TableRow>
            )}
            {data?.items.map((row) => {
              const st = STATUS[row.status] ?? { label: row.status, color: "default" as const };
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    <Avatar
                      src={`/api/v1/public/counselors/${row.id}/photo`}
                      alt={`${row.first_name} ${row.last_name}`}
                      sx={{ width: 34, height: 34, fontSize: 14, bgcolor: "secondary.main" }}
                    >
                      {row.first_name?.charAt(0) ?? "؟"}
                    </Avatar>
                  </TableCell>
                  <TableCell>{row.counselor_code}</TableCell>
                  <TableCell>{row.first_name} {row.last_name}</TableCell>
                  <TableCell>{row.province_name ?? "—"}</TableCell>
                  <TableCell>{row.specialty ?? "—"}</TableCell>
                  <TableCell>{row.license_number ?? "—"}</TableCell>
                  <TableCell>
                    {row.license_expiry_date ? (
                      <Stack direction="row" spacing={0.5} alignItems="center">
                        <span style={{ fontSize: 12 }}>{formatJalali(row.license_expiry_date)}</span>
                        {(() => {
                          // فاز ۱۰۶ - COUN-04: چیپ هشدار فقط تا ۶۰ روز مانده
                          const days = row.license_days_left ?? 999;
                          return days <= 60 ? (
                            <Chip size="small" color={licenseChipColor(days)}
                              label={days < 0 ? "منقضی" : `${days} روز`} />
                          ) : null;
                        })()}
                      </Stack>
                    ) : "—"}
                  </TableCell>
                  <TableCell>{row.service_location_title ?? "—"}</TableCell>
                  <TableCell>{row.capacity ?? "—"}</TableCell>
                  <TableCell><Chip label={st.label} color={st.color} size="small" /></TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} alignItems="center">
                      {/* فاز ۱۳۱ — علت غیرقابل‌رزرو بودن در tooltip */}
                      <Tooltip title={row.bookable
                        ? "مشاور صلاحیت معتبر برای رزرو دارد"
                        : `${(row.bookable_reasons ?? []).join("؛ ") || "صلاحیت معتبر برای رزرو ندارد"} — برای فعال‌سازی از دکمهٔ «فعال‌سازی رزرو» استفاده کنید`}>
                        <span>
                          <Chip size="small" variant="outlined"
                            color={row.bookable ? "success" : "warning"}
                            label={row.bookable ? "قابل رزرو" : "غیرقابل رزرو"} />
                        </span>
                      </Tooltip>
                      {(row.pending_credentials ?? 0) > 0 && (
                        <Chip size="small" color="info" label={`${row.pending_credentials} در انتظار`} />
                      )}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" variant="outlined" label={row.has_account ? "دارد" : "ندارد"} />
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5}>
                      {/* فاز ۱۳۱ — فعال‌سازی رزرو مشاور غیرقابل‌رزرو */}
                      {!row.bookable && (
                        <Button size="small" color="success" onClick={() => setBookableFor(row)}>
                          فعال‌سازی رزرو
                        </Button>
                      )}
                      {/* فاز ۱۲۶ — ویرایش مشاور (خواستهٔ ۴ کارفرما) */}
                      <Button size="small" color="primary" onClick={() => setEditFor(row)}>
                        ویرایش
                      </Button>
                      {/* فاز ۱۲۶ — ایجاد حساب مشاورِ بی‌حساب (خواستهٔ ۳ کارفرما) */}
                      {!row.has_account && (
                        <Button size="small" color="warning"
                          disabled={doEnsureAccount.isPending}
                          onClick={() => doEnsureAccount.mutate(row)}>
                          ایجاد حساب
                        </Button>
                      )}
                      <Button size="small" onClick={() => setCredentialsFor(row)}>مدارک</Button>
                      <Button size="small" onClick={() => setContractsFor(row)}>قرارداد</Button>
                      <Button size="small" onClick={() => setPhotoFor(row)}>عکس</Button>
                      <Button size="small" onClick={() => {
                        if (window.confirm("تغییر وضعیت این مشاور؟")) toggleStatus.mutate(row);
                      }}>
                        {row.status === "active" ? "غیرفعال" : "فعال"}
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

      <CreateDialog open={open} onClose={() => setOpen(false)} onError={setError} />
      {/* فاز ۱۳۲ — مقایسهٔ فایل اکسل با فهرست سیستم */}
      <CompareDialog open={compareOpen} onClose={() => setCompareOpen(false)} onError={setError} />
      {/* فاز ۱۲۶ — ویرایش اطلاعات مشاور (خواستهٔ ۴ کارفرما) */}
      {editFor && (
        <EditDialog counselor={editFor} onClose={() => setEditFor(null)} onError={setError} />
      )}
      <ImportResultDialog result={importResult} onClose={() => setImportResult(null)} />
      {credentialsFor && (
        <CredentialsDialog counselor={credentialsFor} onClose={() => setCredentialsFor(null)} />
      )}
      {contractsFor && (
        <ContractsDialog counselor={contractsFor} onClose={() => setContractsFor(null)} onError={setError} />
      )}
      {photoFor && (
        <PhotoDialog counselor={photoFor} onClose={() => setPhotoFor(null)} onError={setError} />
      )}
      {/* فاز ۱۳۱ — فعال‌سازی رزرو (تأیید مجوز پایه B05) */}
      {bookableFor && (
        <BookableDialog counselor={bookableFor} onClose={() => setBookableFor(null)} onError={setError} />
      )}
    </Stack>
  );
}

// فاز ۱۳۲ — مقایسهٔ فایل اکسل کارفرما با فهرست مشاوران: چه کسانی در سیستم
// هستند اما در فایل نیستند و برعکس؛ کلید تطبیق «کد ملی» است و هیچ داده‌ای
// درج یا تغییر نمی‌کند. خروجی اکسل چهارشتی هم برای گزارش دارد.
function CompareDialog({ open, onClose, onError }: { open: boolean; onClose: () => void; onError: (m: string) => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<CounselorCompareResult | null>(null);
  const [tab, setTab] = useState<"system" | "file">("system");
  const doCompare = useMutation({
    mutationFn: (f: File) => compareCounselorsXlsx(f),
    onSuccess: (res) => setResult(res),
    onError: (e) => onError(errDetail(e)),
  });
  const doExport = useMutation({
    mutationFn: (f: File) => exportCounselorsCompareXlsx(f),
    onError: (e) => onError(errDetail(e)),
  });
  const closeAll = () => { setResult(null); setFile(null); onClose(); };
  return (
    <Dialog open={open} onClose={closeAll} maxWidth="md" fullWidth>
      <DialogTitle>مقایسهٔ فایل اکسل با فهرست مشاوران</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Typography variant="body2" color="text.secondary">
            کلید تطبیق «کد ملی» است؛ هیچ مشاوری درج یا تغییر نمی‌کند. ردیف‌های با کدملی نامعتبر جداگانه گزارش می‌شوند.
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center" useFlexGap flexWrap="wrap">
            <Button variant="contained" component="label">
              انتخاب فایل اکسل
              <input hidden type="file" accept=".xlsx"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); e.target.value = ""; }} />
            </Button>
            {file && <Typography variant="body2">{file.name}</Typography>}
            <Button variant="outlined" disabled={!file || doCompare.isPending}
              onClick={() => file && doCompare.mutate(file)}>
              {doCompare.isPending ? "در حال مقایسه…" : "مقایسه"}
            </Button>
          </Stack>
          {result && (
            <>
              <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                <Chip clickable color="warning" onClick={() => setTab("system")}
                  variant={tab === "system" ? "filled" : "outlined"}
                  label={`فقط در سیستم: ${result.only_in_system.length}`} />
                <Chip clickable color="info" onClick={() => setTab("file")}
                  variant={tab === "file" ? "filled" : "outlined"}
                  label={`فقط در فایل: ${result.only_in_file.length}`} />
                <Chip label={`در هر دو: ${result.in_both}`} />
                <Chip label={`کل سیستم: ${result.system_total}`} />
                <Chip label={`کل فایل: ${result.file_total}`} />
                {result.invalid_rows.length > 0 && (
                  <Chip color="error" label={`کدملی نامعتبر: ${result.invalid_rows.length}`} />
                )}
              </Stack>
              <TableContainer component={Paper} variant="outlined" sx={{ maxHeight: 380 }}>
                <Table size="small" stickyHeader>
                  {tab === "system" ? (
                    <>
                      <TableHead>
                        <TableRow>
                          <TableCell>کد مشاور</TableCell><TableCell>نام و نام خانوادگی</TableCell>
                          <TableCell>کد ملی</TableCell><TableCell>موبایل</TableCell>
                          <TableCell>استان</TableCell><TableCell>وضعیت</TableCell><TableCell>قابل رزرو</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {result.only_in_system.map((r) => (
                          <TableRow key={r.national_id ?? r.counselor_code}>
                            <TableCell>{r.counselor_code}</TableCell>
                            <TableCell>{r.name}</TableCell>
                            <TableCell>{r.national_id ?? "—"}</TableCell>
                            <TableCell>{r.mobile ?? "—"}</TableCell>
                            <TableCell>{r.province ?? "—"}</TableCell>
                            <TableCell>{STATUS[r.status]?.label ?? r.status}</TableCell>
                            <TableCell>{r.bookable ? "بله" : "خیر"}</TableCell>
                          </TableRow>
                        ))}
                        {result.only_in_system.length === 0 && (
                          <TableRow><TableCell colSpan={7} align="center">همهٔ مشاوران سیستم در فایل شما هستند</TableCell></TableRow>
                        )}
                      </TableBody>
                    </>
                  ) : (
                    <>
                      <TableHead>
                        <TableRow>
                          <TableCell>ردیف فایل</TableCell><TableCell>نام و نام خانوادگی</TableCell>
                          <TableCell>کد ملی</TableCell><TableCell>موبایل</TableCell>
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {result.only_in_file.map((r) => (
                          <TableRow key={`${r.row}-${r.national_id ?? r.name}`}>
                            <TableCell>{r.row}</TableCell>
                            <TableCell>{r.name || "—"}</TableCell>
                            <TableCell>{r.national_id ?? "—"}</TableCell>
                            <TableCell>{r.mobile ?? "—"}</TableCell>
                          </TableRow>
                        ))}
                        {result.only_in_file.length === 0 && (
                          <TableRow><TableCell colSpan={4} align="center">همهٔ افراد فایل در سیستم هستند</TableCell></TableRow>
                        )}
                      </TableBody>
                    </>
                  )}
                </Table>
              </TableContainer>
            </>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button variant="outlined" color="success" disabled={!file || !result || doExport.isPending}
          onClick={() => file && doExport.mutate(file)}>
          {doExport.isPending ? "در حال آماده‌سازی…" : "خروجی اکسل مقایسه"}
        </Button>
        <Button onClick={closeAll}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

function CreateDialog({ open, onClose, onError }: { open: boolean; onClose: () => void; onError: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const [createAccount, setCreateAccount] = useState(false);
  const [licenseExpiry, setLicenseExpiry] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { data: locations } = useQuery({ queryKey: ["locations"], queryFn: fetchServiceLocations, enabled: open });
  // فاز ۱۲۷ — retry + فالبک عمومی داخل fetchProvinces؛ کش ۵ دقیقه‌ای برای پرهیز از خالی‌ماندن کمبو بعد از ری‌استارت API
  // فاز ۱۳۲ — سه لایهٔ فالبک در fetchProvinces + امکان «تلاش دوباره» در فرم
  const { data: provinces, isError: provincesError, refetch: refetchProvinces } = useQuery({ queryKey: ["provinces"], queryFn: fetchProvinces, enabled: open, retry: 1, staleTime: 5 * 60_000, refetchOnMount: "always" });

  useEffect(() => {
    if (open) { setForm({}); setCreateAccount(false); setFormError(null); setLicenseExpiry(undefined); }
  }, [open]);

  const set = (k: string) => (e: { target: { value: string } }) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await createCounselor({
        counselor_code: form.counselor_code?.trim(),
        first_name: form.first_name?.trim(),
        last_name: form.last_name?.trim(),
        national_id: form.national_id?.trim() || undefined,
        professional_title: form.professional_title?.trim() || undefined,
        degree: form.degree?.trim() || undefined,
        specialty: form.specialty?.trim() || undefined,
        license_number: form.license_number?.trim() || undefined,
        license_expiry_date: licenseExpiry,
        work_mobile: form.work_mobile?.trim() || undefined,
        email: form.email?.trim() || undefined,
        capacity: form.capacity ? Number(form.capacity) : undefined,
        service_location_id: form.service_location_id || undefined,
        province_code: form.province_code || undefined,
        professional_rank: form.professional_rank?.trim() || undefined,
        contract_number: form.contract_number?.trim() || undefined,
        sheba_number: form.sheba_number?.trim() || undefined,
        detailed_code: form.detailed_code?.trim() || undefined,
        create_account: createAccount,
        username: createAccount ? form.username?.trim() : undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["counselors"] });
      onClose();
    } catch (err) {
      setFormError(errDetail(err));
      onError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>مشاور جدید</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} mt={1}>
            <FormGrid>
              <TextField label="کد مشاور *" value={form.counselor_code ?? ""} onChange={set("counselor_code")} required />
              <TextField label="کد ملی (متن، ۱۰ رقم)" value={form.national_id ?? ""} onChange={set("national_id")} />
              <TextField label="نام *" value={form.first_name ?? ""} onChange={set("first_name")} required />
              <TextField label="نام خانوادگی *" value={form.last_name ?? ""} onChange={set("last_name")} required />
              <TextField label="عنوان حرفه‌ای" value={form.professional_title ?? ""} onChange={set("professional_title")} />
              <TextField label="تخصص" value={form.specialty ?? ""} onChange={set("specialty")} />
              <TextField label="شماره مجوز" value={form.license_number ?? ""} onChange={set("license_number")} />
              <TextField label="ظرفیت" type="number" value={form.capacity ?? ""} onChange={set("capacity")} />
              <JalaliDateField
                label="تاریخ اعتبار مجوز"
                value={licenseExpiry}
                onChange={(iso) => setLicenseExpiry(iso)}
              />
              <TextField label="تماس کاری (متن)" value={form.work_mobile ?? ""} onChange={set("work_mobile")} />
              <TextField label="ایمیل" value={form.email ?? ""} onChange={set("email")} slotProps={{ htmlInput: { dir: "ltr" } }} />
              <FormControl fullWidth size="small">
                <InputLabel>محل خدمت</InputLabel>
                <Select value={form.service_location_id ?? ""} onChange={set("service_location_id")} label="محل خدمت">
                  <MenuItem value="">—</MenuItem>
                  {locations?.map((l) => <MenuItem key={l.id} value={l.id}>{l.title} ({l.code})</MenuItem>)}
                </Select>
              </FormControl>
              <FormControl fullWidth size="small">
                <InputLabel>استان</InputLabel>
                <Select value={form.province_code ?? ""} onChange={set("province_code")} label="استان">
                  <MenuItem value="">—</MenuItem>
                  {/* فاز ۱۲۷ — کد ذخیره‌شدهٔ خارج از فهرست (دادهٔ قدیمی) قابل دیدن و اصلاح است */}
                  {form.province_code && provinces && !provinces.some((p) => p.code === form.province_code) && (
                    <MenuItem value={form.province_code}>
                      کد {form.province_code} — خارج از فهرست (برای اصلاح، استان درست را انتخاب کنید)
                    </MenuItem>
                  )}
                  {provinces?.map((p) => <MenuItem key={p.code} value={p.code}>{p.name} ({p.code})</MenuItem>)}
                </Select>
              </FormControl>
              {/* فاز ۱۳۲ — اگر فهرست استان‌ها به‌هر دلیل بارگذاری نشد: هشدار + تلاش دوباره */}
              {provincesError && (
                <Alert severity="warning" sx={{ gridColumn: "1 / -1" }}
                  action={<Button size="small" onClick={() => refetchProvinces()}>تلاش دوباره</Button>}>
                  فهرست استان‌ها بارگذاری نشد — برای انتخاب استان دوباره تلاش کنید.
                </Alert>
              )}
              <TextField label="رتبه حرفه‌ای" value={form.professional_rank ?? ""} onChange={set("professional_rank")} />
              <TextField label="شماره قرارداد" value={form.contract_number ?? ""} onChange={set("contract_number")} />
              <TextField label="کد تفضیلی شخص" value={form.detailed_code ?? ""} onChange={set("detailed_code")} />
              <TextField label="شماره شبا (IR...)" value={form.sheba_number ?? ""} onChange={set("sheba_number")}
                slotProps={{ htmlInput: { dir: "ltr" } }} />
            </FormGrid>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input type="checkbox" checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} />
              ایجاد حساب ورود (نقش ثابت مشاور — حساب «در انتظار فعال‌سازی» ساخته می‌شود)
            </label>
            {createAccount && (
              <TextField label="نام کاربری حساب *" value={form.username ?? ""} onChange={set("username")} required />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? "در حال ثبت…" : "ایجاد"}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/* فاز ۱۲۶ — ویرایش اطلاعات مشاور (خواستهٔ ۴ کارفرما)؛ PATCH فقط فیلدهای پُر را می‌فرستد */
function EditDialog({ counselor, onClose, onError }: { counselor: Counselor; onClose: () => void; onError: (m: string) => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({
    professional_title: counselor.professional_title ?? "",
    degree: counselor.degree ?? "",
    specialty: counselor.specialty ?? "",
    license_number: counselor.license_number ?? "",
    work_mobile: counselor.work_mobile ?? "",
    email: counselor.email ?? "",
    capacity: counselor.capacity != null ? String(counselor.capacity) : "",
    province_code: counselor.province_code ?? "",
    professional_rank: counselor.professional_rank ?? "",
    contract_number: counselor.contract_number ?? "",
    sheba_number: counselor.sheba_number ?? "",
    detailed_code: counselor.detailed_code ?? "",
  });
  const [licenseExpiry, setLicenseExpiry] = useState<string | undefined>(counselor.license_expiry_date ?? undefined);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const { data: provinces, isError: provincesError, refetch: refetchProvinces } = useQuery({ queryKey: ["provinces"], queryFn: fetchProvinces, retry: 1, staleTime: 5 * 60_000, refetchOnMount: "always" });

  const set = (k: string) => (e: { target: { value: string } }) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await updateCounselor(counselor.id, {
        professional_title: form.professional_title?.trim() || undefined,
        degree: form.degree?.trim() || undefined,
        specialty: form.specialty?.trim() || undefined,
        license_number: form.license_number?.trim() || undefined,
        license_expiry_date: licenseExpiry,
        work_mobile: form.work_mobile?.trim() || undefined,
        email: form.email?.trim() || undefined,
        capacity: form.capacity ? Number(form.capacity) : undefined,
        province_code: form.province_code || undefined,
        professional_rank: form.professional_rank?.trim() || undefined,
        contract_number: form.contract_number?.trim() || undefined,
        sheba_number: form.sheba_number?.trim() || undefined,
        detailed_code: form.detailed_code?.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["counselors"] });
      onClose();
    } catch (err) {
      setFormError(errDetail(err));
      onError(errDetail(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <form onSubmit={submit}>
        <DialogTitle>ویرایش مشاور — {counselor.first_name} {counselor.last_name} ({counselor.counselor_code})</DialogTitle>
        <DialogContent>
          {formError && <Alert severity="error" sx={{ mb: 2 }}>{formError}</Alert>}
          <Stack spacing={2} mt={1}>
            <FormGrid>
              <TextField label="عنوان حرفه‌ای" value={form.professional_title ?? ""} onChange={set("professional_title")} />
              <TextField label="تخصص" value={form.specialty ?? ""} onChange={set("specialty")} />
              <TextField label="مدرک تحصیلی" value={form.degree ?? ""} onChange={set("degree")} />
              <TextField label="شماره مجوز" value={form.license_number ?? ""} onChange={set("license_number")} />
              <JalaliDateField
                label="تاریخ اعتبار مجوز"
                value={licenseExpiry}
                onChange={(iso) => setLicenseExpiry(iso)}
              />
              <TextField label="تماس کاری" value={form.work_mobile ?? ""} onChange={set("work_mobile")} />
              <TextField label="ایمیل" value={form.email ?? ""} onChange={set("email")} slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextField label="ظرفیت" type="number" value={form.capacity ?? ""} onChange={set("capacity")} />
              <FormControl fullWidth size="small">
                <InputLabel>استان</InputLabel>
                <Select value={form.province_code ?? ""} onChange={set("province_code")} label="استان">
                  <MenuItem value="">—</MenuItem>
                  {/* فاز ۱۲۷ — کد ذخیره‌شدهٔ خارج از فهرست (دادهٔ قدیمی) قابل دیدن و اصلاح است */}
                  {form.province_code && provinces && !provinces.some((p) => p.code === form.province_code) && (
                    <MenuItem value={form.province_code}>
                      کد {form.province_code} — خارج از فهرست (برای اصلاح، استان درست را انتخاب کنید)
                    </MenuItem>
                  )}
                  {provinces?.map((p) => <MenuItem key={p.code} value={p.code}>{p.name} ({p.code})</MenuItem>)}
                </Select>
              </FormControl>
              {/* فاز ۱۳۲ — اگر فهرست استان‌ها به‌هر دلیل بارگذاری نشد: هشدار + تلاش دوباره */}
              {provincesError && (
                <Alert severity="warning" sx={{ gridColumn: "1 / -1" }}
                  action={<Button size="small" onClick={() => refetchProvinces()}>تلاش دوباره</Button>}>
                  فهرست استان‌ها بارگذاری نشد — برای انتخاب استان دوباره تلاش کنید.
                </Alert>
              )}
              <TextField label="رتبه حرفه‌ای" value={form.professional_rank ?? ""} onChange={set("professional_rank")} />
              <TextField label="شماره قرارداد" value={form.contract_number ?? ""} onChange={set("contract_number")} />
              <TextField label="کد تفضیلی شخص" value={form.detailed_code ?? ""} onChange={set("detailed_code")} />
              <TextField label="شماره شبا (IR...)" value={form.sheba_number ?? ""} onChange={set("sheba_number")}
                slotProps={{ htmlInput: { dir: "ltr" } }} />
            </FormGrid>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={busy}>{busy ? "در حال ذخیره…" : "ذخیره"}</Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/* فاز ۶۴: نتیجهٔ بارگذاری فایل مشاوران — خلاصهٔ ایجاد/به‌روزرسانی و خطای ردیف‌ها */
function ImportResultDialog({ result, onClose }: { result: CounselorImportResult | null; onClose: () => void }) {
  return (
    <Dialog open={result !== null} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>نتیجهٔ بارگذاری فایل مشاوران</DialogTitle>
      <DialogContent>
        {result && (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip label={`مجموع ردیف‌ها: ${result.total}`} variant="outlined" />
              <Chip color="success" label={`ایجاد: ${result.created}`} />
              <Chip color="info" label={`به‌روزرسانی: ${result.updated}`} />
              <Chip color={result.failed ? "error" : "default"} label={`خطا: ${result.failed}`} />
            </Stack>
            {result.errors.length > 0 && (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell sx={{ width: 70 }}>ردیف</TableCell>
                    <TableCell>خطا</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {result.errors.map((e) => (
                    <TableRow key={e.row}>
                      <TableCell>{e.row}</TableCell>
                      <TableCell>{e.message}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            {result.created > 0 && (
              <Typography variant="body2" color="text.secondary">
                برای مشاوران جدید، حساب ورود فعال شد: نام کاربری = کد ملی، رمز عبور اولیه = شماره تماس (موبایل) درج‌شده در فایل.
              </Typography>
            )}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button variant="contained" onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

/* فاز ۲۸ - B05: مدیریت مدارک و صلاحیت مشاور — فاز ۴۹: فرم بازطراحی‌شده (گرید واکنش‌گرا) */
function CredentialsDialog({ counselor, onClose }: {
  counselor: Counselor; onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<Record<string, string>>({});
  const [issuedAt, setIssuedAt] = useState<string | undefined>(undefined);
  const [expiresAt, setExpiresAt] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const { data: creds, isLoading } = useQuery({
    queryKey: ["credentials", counselor.id],
    queryFn: () => fetchCredentials(counselor.id),
  });

  useEffect(() => {
    if (counselor.id) { setForm({}); setIssuedAt(undefined); setExpiresAt(undefined); setFormError(null); }
  }, [counselor.id]);

  const set = (k: string) => (e: { target: { value: string } }) => setForm((p) => ({ ...p, [k]: e.target.value }));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await addCredential(counselor.id, {
        kind: form.kind || "license",
        title: form.title?.trim(),
        license_number: form.license_number?.trim() || undefined,
        issued_at: issuedAt,
        expires_at: expiresAt,
      });
      setForm({});
      setIssuedAt(undefined);
      setExpiresAt(undefined);
      queryClient.invalidateQueries({ queryKey: ["credentials", counselor.id] });
      queryClient.invalidateQueries({ queryKey: ["counselors"] });
    } catch (e) {
      setFormError(errDetail(e));
    } finally {
      setBusy(false);
    }
  };

  const KIND: Record<string, string> = {
    license: "مجوز حرفه‌ای",
    degree: "مدرک تحصیلی",
    certificate: "گواهی‌نامه",
    // فاز ۱۳۳ — kindهای رسیده از کارتابل رزپرو (همگام‌سازی مدارک مشاوران)
    permit_photo: "پروانه کار",
    deed_photo: "سند",
    personal_photo: "عکس پرسنلی",
    other: "سایر مدارک",
  };
  const CRED_STATUS: Record<string, { label: string; color: "warning" | "success" | "error" }> = {
    pending: { label: "در انتظار بررسی", color: "warning" },
    approved: { label: "تأییدشده", color: "success" },
    rejected: { label: "ردشده", color: "error" },
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>مدارک و صلاحیت — {counselor.first_name} {counselor.last_name} (B05)</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {formError && <Alert severity="error">{formError}</Alert>}
          <form onSubmit={submit}>
            <FormGrid>
              <FormControl size="small" fullWidth>
                <InputLabel>نوع مدرک</InputLabel>
                <Select value={form.kind ?? "license"} onChange={set("kind")} label="نوع مدرک">
                  <MenuItem value="license">مجوز حرفه‌ای</MenuItem>
                  <MenuItem value="degree">مدرک تحصیلی</MenuItem>
                  <MenuItem value="certificate">گواهی‌نامه</MenuItem>
                </Select>
              </FormControl>
              <TextField size="small" required label="عنوان مدرک" value={form.title ?? ""} onChange={set("title")} />
              <TextField size="small" label="شماره مدرک" value={form.license_number ?? ""} onChange={set("license_number")} />
              <JalaliDateField label="تاریخ صدور" value={issuedAt} onChange={setIssuedAt} />
              <JalaliDateField label="تاریخ انقضا" value={expiresAt} onChange={setExpiresAt} />
              <Box sx={{ gridColumn: "1 / -1" }} display="flex" justifyContent="flex-end">
                <Button type="submit" variant="contained" disabled={busy}>افزودن مدرک</Button>
              </Box>
            </FormGrid>
          </form>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>نوع</TableCell>
                <TableCell>عنوان</TableCell>
                <TableCell>شماره</TableCell>
                <TableCell>انقضا</TableCell>
                <TableCell>وضعیت بررسی</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={5} align="center"><CircularProgress size={20} /></TableCell></TableRow>
              )}
              {creds?.map((c: CounselorCredential) => {
                const st = CRED_STATUS[c.verification_status] ?? { label: c.verification_status, color: "default" as never };
                return (
                  <TableRow key={c.id}>
                    <TableCell>{KIND[c.kind] ?? c.kind}</TableCell>
                    <TableCell>{c.title}</TableCell>
                    <TableCell>{c.license_number ?? "—"}</TableCell>
                    <TableCell>{c.expires_at ? formatJalali(c.expires_at) : "—"}</TableCell>
                    <TableCell>
                      <Chip size="small" label={st.label} color={st.color} />
                      {c.review_note && (
                        <Typography variant="caption" display="block" color="text.secondary">{c.review_note}</Typography>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
              {!isLoading && creds?.length === 0 && (
                <TableRow><TableCell colSpan={5} align="center">مدرکی ثبت نشده است</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}

/* فاز ۴۹ - عکس مشاور: آپلود با پیش‌نمایش؛ خانم‌ها می‌توانند عکس با حجاب داشته باشند */
function PhotoDialog({ counselor, onClose, onError }: {
  counselor: Counselor; onClose: () => void; onError: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const pick = (f: File | null) => {
    setFile(f);
    setPreview(f ? URL.createObjectURL(f) : null);
  };

  const submit = async () => {
    if (!file) return;
    setBusy(true);
    try {
      await uploadCounselorPhoto(counselor.id, file);
      await queryClient.invalidateQueries({ queryKey: ["counselors"] });
      onClose();
    } catch (e) {
      onError(errDetail(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>عکس مشاور — {counselor.first_name} {counselor.last_name}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }} alignItems="center">
          <Avatar
            src={preview ?? `/api/v1/public/counselors/${counselor.id}/photo`}
            sx={{ width: 140, height: 140, fontSize: 48, bgcolor: "secondary.main" }}
          >
            {counselor.first_name?.charAt(0) ?? "؟"}
          </Avatar>
          <Button variant="outlined" component="label">
            انتخاب تصویر (JPEG/PNG/WebP — حداکثر ۲MB)
            <input
              type="file" accept="image/jpeg,image/png,image/webp" hidden
              onChange={(e) => pick(e.target.files?.[0] ?? null)}
            />
          </Button>
          <Typography variant="caption" color="text.secondary">
            در سایت عمومی و پروفایل مشاور نمایش داده می‌شود. برای مشاوران خانم می‌توانید عکس با حجاب انتخاب کنید.
          </Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button variant="contained" disabled={!file || busy} onClick={submit}>
          {busy ? "در حال بارگذاری…" : "بارگذاری"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۰۶ - COUN-05: قرارداد نسخه‌دار مشاور (append-only)
// هر ثبت، نسخهٔ جدید می‌سازد و نسخه‌های قبلی فقط غیرفعال می‌شوند؛ سوابق
// کامل حفظ می‌ماند (بند ۲-۳ گ۸ سند اجرایی). مبنای تسویه (ماژول ۸) است.
// ---------------------------------------------------------------------------
function ContractsDialog({ counselor, onClose, onError }: {
  counselor: Counselor;
  onClose: () => void;
  onError: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ["counselor-contracts", counselor.id],
    queryFn: () => fetchCounselorContracts(counselor.id),
  });
  const [title, setTitle] = useState("");
  const [contractNumber, setContractNumber] = useState("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [centerShare, setCenterShare] = useState<string>("");
  const [counselorShare, setCounselorShare] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const add = useMutation({
    mutationFn: () => addCounselorContract(counselor.id, {
      title,
      contract_number: contractNumber || null,
      start_date: startDate || null,
      end_date: endDate || null,
      share_center_pct: centerShare ? Number(centerShare) : null,
      share_counselor_pct: counselorShare ? Number(counselorShare) : null,
      notes: notes || null,
    }),
    onSuccess: () => {
      setTitle(""); setContractNumber(""); setStartDate("");
      setEndDate(""); setCenterShare(""); setCounselorShare(""); setNotes("");
      queryClient.invalidateQueries({ queryKey: ["counselor-contracts", counselor.id] });
      queryClient.invalidateQueries({ queryKey: ["counselors"] });
    },
    onError: (e) => onError(errDetail(e)),
    onSettled: () => setBusy(false),
  });

  const submit = () => {
    if (!title.trim()) { onError("عنوان قرارداد الزامی است"); return; }
    setBusy(true);
    add.mutate();
  };

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        قراردادهای {counselor.first_name} {counselor.last_name}
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="caption" color="text.secondary">
          نسخه‌های قبلی حذف نمی‌شوند؛ ثبت نسخهٔ جدید، نسخهٔ قبلی را غیرفعال می‌کند.
        </Typography>
        {isLoading ? (
          <Box display="flex" justifyContent="center" py={3}><CircularProgress size={24} /></Box>
        ) : (
          <Table size="small" sx={{ mt: 1 }}>
            <TableHead>
              <TableRow>
                <TableCell>نسخه</TableCell>
                <TableCell>عنوان</TableCell>
                <TableCell>شماره</TableCell>
                <TableCell>شروع</TableCell>
                <TableCell>پایان</TableCell>
                <TableCell>سهم مرکز/مشاور</TableCell>
                <TableCell>وضعیت</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {(data ?? []).map((c: CounselorContract) => (
                <TableRow key={c.id}>
                  <TableCell>{c.version_no}</TableCell>
                  <TableCell>{c.title}</TableCell>
                  <TableCell>{c.contract_number ?? "—"}</TableCell>
                  <TableCell>{c.start_date ? formatJalali(c.start_date) : "—"}</TableCell>
                  <TableCell>{c.end_date ? formatJalali(c.end_date) : "—"}</TableCell>
                  <TableCell>
                    {c.share_center_pct !== null && c.share_counselor_pct !== null
                      ? `${c.share_center_pct}٪ / ${c.share_counselor_pct}٪` : "—"}
                  </TableCell>
                  <TableCell>
                    <Chip size="small" color={c.is_active ? "success" : "default"}
                      variant="outlined" label={c.is_active ? "فعال" : "بایگانی"} />
                  </TableCell>
                </TableRow>
              ))}
              {(data ?? []).length === 0 && (
                <TableRow><TableCell colSpan={7} align="center">نسخه‌ای ثبت نشده است</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        )}

        <Typography variant="subtitle2" fontWeight={700} sx={{ mt: 3, mb: 1 }}>
          ثبت نسخهٔ جدید
        </Typography>
        <FormGrid>
          <TextField size="small" label="عنوان قرارداد *" value={title}
            onChange={(e) => setTitle(e.target.value)} />
          <TextField size="small" label="شماره قرارداد" value={contractNumber}
            onChange={(e) => setContractNumber(e.target.value)} />
          <JalaliDateField label="تاریخ شروع" value={startDate || undefined} onChange={(v) => setStartDate(v ?? "")} />
          <JalaliDateField label="تاریخ پایان" value={endDate || undefined} onChange={(v) => setEndDate(v ?? "")} />
          <TextField size="small" type="number" label="سهم مرکز (٪)" value={centerShare}
            onChange={(e) => setCenterShare(e.target.value)} inputProps={{ min: 0, max: 100 }} />
          <TextField size="small" type="number" label="سهم مشاور (٪)" value={counselorShare}
            onChange={(e) => setCounselorShare(e.target.value)} inputProps={{ min: 0, max: 100 }} />
          <TextField size="small" className="full" label="یادداشت" value={notes}
            onChange={(e) => setNotes(e.target.value)} multiline minRows={2} />
        </FormGrid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
        <Button variant="contained" disabled={busy} onClick={submit}>
          {busy ? "در حال ثبت…" : "ثبت نسخهٔ جدید"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

/** فاز ۱۳۱ — فعال‌سازی رزرو مشاور غیرقابل‌رزرو (B05): تأیید مستقیم مجوز پایه
 * یا ارجاع به «بازبینی صلاحیت» برای تأیید مدرک؛ علت‌ها از bookable_reasons. */
function BookableDialog({ counselor, onClose, onError }: {
  counselor: Counselor;
  onClose: () => void;
  onError: (m: string) => void;
}) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [expiry, setExpiry] = useState<string | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasons = counselor.bookable_reasons ?? [];

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await updateCounselor(counselor.id, {
        license_verified: true,
        ...(expiry ? { license_expiry_date: expiry } : {}),
      });
      await queryClient.invalidateQueries({ queryKey: ["counselors"] });
      onClose();
    } catch (e) {
      const m = errDetail(e);
      setError(m);
      onError(m);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>فعال‌سازی رزرو — {counselor.first_name} {counselor.last_name}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {reasons.length > 0 && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            <Typography variant="body2" fontWeight={700}>علت غیرقابل‌رزرو بودن:</Typography>
            <ul style={{ margin: "6px 0 0", paddingRight: 18 }}>
              {reasons.map((r) => <li key={r}><Typography variant="body2">{r}</Typography></li>)}
            </ul>
          </Alert>
        )}
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          با تأیید «مجوز پایه»، مشاور بلافاصله قابل رزرو می‌شود (اگر تاریخ انقضا خالی بماند،
          مجوز بدون انقضا در نظر گرفته می‌شود). راه دیگر: تأیید حداقل یک مدرک معتبر در
          «بازبینی صلاحیت» که مشاور را خودکار قابل رزرو می‌کند.
        </Typography>
        <Stack spacing={1.5}>
          <JalaliDateField label="تاریخ انقضای مجوز پایه (اختیاری)" value={expiry} onChange={setExpiry} />
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="outlined"
              onClick={() => navigate("/verification-reviews")}>
              بازبینی صلاحیت (تأیید مدرک)
            </Button>
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button variant="contained" color="success" disabled={busy} onClick={submit}>
          {busy ? "در حال ثبت…" : "تأیید مجوز پایه و فعال‌سازی رزرو"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
