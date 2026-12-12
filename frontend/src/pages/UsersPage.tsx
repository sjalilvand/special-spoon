import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import BlockRoundedIcon from "@mui/icons-material/BlockRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import HowToRegRoundedIcon from "@mui/icons-material/HowToRegRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import LoginRoundedIcon from "@mui/icons-material/LoginRounded";
import ManageAccountsRoundedIcon from "@mui/icons-material/ManageAccountsRounded";
import TimerRoundedIcon from "@mui/icons-material/TimerRounded";
import VpnKeyRoundedIcon from "@mui/icons-material/VpnKeyRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FormEvent, useState } from "react";
import { errDetail } from "../api/client";
import { startImpersonation } from "../auth/impersonation";
import { useAuth } from "../auth/AuthContext";
import {
  ROLE_OPTIONS,
  createActivationToken,
  createUser,
  fetchUsers,
  impersonateUser,
  resetUserPassword,
  roleTitle,
  setUserRoles,
  updateUserAccess,
  updateUserFields,
  updateUserOrganization,
  updateUserStatus,
} from "../api/auth";
import { fetchRoles } from "../api/rbac";
import { fetchOrganizations } from "../api/organizations";
import type { UserRow } from "../api/auth";
import { formatJalaliDateTime } from "../utils/jalali";
import { TableToolbar } from "../components/TableToolbar";
import { useLocation, useNavigate } from "react-router-dom";

const STATUS_META: Record<string, { label: string; color: "success" | "warning" | "default" }> = {
  active: { label: "فعال", color: "success" },
  pending_activation: { label: "در انتظار فعال‌سازی", color: "warning" },
  disabled: { label: "غیرفعال", color: "default" },
};

// فاز ۸۷: گزینه‌های عمر توکن — دائمی یا موقت چندساعته
const TOKEN_HOURS_OPTIONS = [
  { value: 0, label: "دائمی (پیش‌فرض)" },
  { value: 1, label: "۱ ساعت" },
  { value: 2, label: "۲ ساعت" },
  { value: 4, label: "۴ ساعت" },
  { value: 8, label: "۸ ساعت" },
  { value: 24, label: "۲۴ ساعت" },
];

export function tokenLifetimeLabel(tokenHours: number | null): string {
  return tokenHours && tokenHours > 0 ? `موقت — ${tokenHours} ساعت` : "دائمی";
}

export default function UsersPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const { user: me } = useAuth();
  const [page, setPage] = useState(0);
  // فاز ۱۳۰ — تعداد سطرها: ۱۰/۲۰/۵۰/۱۰۰/۲۰۰ (پیش‌فرض ۱۰)
  const [rpp, setRpp] = useState<number>(10);
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<{ username: string; token: string; expires_at: string } | null>(null);
  const [rolesTarget, setRolesTarget] = useState<UserRow | null>(null);
  const [accessTarget, setAccessTarget] = useState<UserRow | null>(null);
  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [pwTarget, setPwTarget] = useState<UserRow | null>(null);
  const [pwResult, setPwResult] = useState<string | null>(null);
  // فاز ۷۴: فهرست سازمان‌ها برای نمایش/انتساب ستون سازمان
  const orgsQ = useQuery({ queryKey: ["organizations"], queryFn: fetchOrganizations });
  const orgName = (id: string | null) =>
    id ? orgsQ.data?.find((o) => o.id === id)?.name ?? "—" : "—";

  const { data, isLoading } = useQuery({
    queryKey: ["users", page, search, rpp],
    queryFn: () => fetchUsers({ page: page + 1, page_size: rpp, search: search || undefined }),
  });

  const toggleStatus = useMutation({
    mutationFn: (row: UserRow) =>
      updateUserStatus(row.id, row.status === "disabled" ? "active" : "disabled"),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["users"] }),
    onError: (e) => setError(errDetail(e)),
  });

  const makeToken = useMutation({
    mutationFn: (row: UserRow) => createActivationToken(row.id),
    onSuccess: (res, row) =>
      setTokenInfo({ username: row.username, token: res.token, expires_at: res.expires_at }),
    onError: (e) => setError(errDetail(e)),
  });

  // فاز ۶۰: «ورود به کارتابل» = ورود واقعی با هویت کاربر (impersonation) —
  // کل پنل با نقش و دسترسی‌های همان کاربر بالا می‌آید؛ منوها، داده‌ها، همه‌چیز.
  const impersonate = useMutation({
    mutationFn: (row: UserRow) => impersonateUser(row.id),
    onSuccess: (res, row) => {
      startImpersonation({
        token: res.access_token,
        userId: row.id,
        username: row.username,
        displayName: row.display_name,
        returnPath: location.pathname + location.search,
        startedAt: new Date().toISOString(),
      });
      // reload کامل — AuthContext با توکن جدید /auth/me همان کاربر را می‌گیرد
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      window.location.assign(`${base}/`);
    },
    onError: (e) => setError(errDetail(e)),
  });

  return (
    <Stack spacing={2}>
      <Box display="flex" justifyContent="space-between" alignItems="center" gap={2}>
        <Typography variant="h6" fontWeight={700}>
          مدیریت حساب‌ها و نقش‌ها
        </Typography>
        <Button variant="contained" onClick={() => setCreateOpen(true)}>
          حساب جدید
        </Button>
      </Box>

      {error && <Alert severity="error" onClose={() => setError(null)}>{error}</Alert>}

      {/* فاز ۱۳۰ — جست‌وجو و تعداد سطرها */}
      <TableToolbar
        search={search}
        onSearchChange={(v) => { setPage(0); setSearch(v); }}
        rowsPerPage={rpp}
        onRowsPerPageChange={(n) => { setPage(0); setRpp(n); }}
        searchLabel="جست‌وجو (نام کاربری یا نام نمایشی)"
      />

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>نام کاربری</TableCell>
              <TableCell>نام نمایشی</TableCell>
              <TableCell>ایمیل</TableCell>
              <TableCell>موبایل</TableCell>
              <TableCell>نقش‌ها</TableCell>
              <TableCell>سازمان</TableCell>
              <TableCell>توکن</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>آخرین ورود</TableCell>
              <TableCell align="center">عملیات</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {isLoading && (
              <TableRow>
                <TableCell colSpan={10} align="center">
                  <CircularProgress size={24} />
                </TableCell>
              </TableRow>
            )}
            {data?.items.map((row) => {
              const meta = STATUS_META[row.status] ?? { label: row.status, color: "default" as const };
              return (
                <TableRow key={row.id}>
                  <TableCell>{row.username}</TableCell>
                  <TableCell>{row.display_name}</TableCell>
                  {/* فاز ۱۱۱ — نمایش کامل مشخصات (ایمیل/موبایل) در همهٔ صفحات و جست‌وجوها */}
                  <TableCell>
                    <Typography variant="body2" noWrap sx={{ maxWidth: 180 }}>
                      {row.email || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" noWrap sx={{ maxWidth: 120 }} dir="ltr">
                      {row.mobile || "—"}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {row.roles.length === 0 && <Typography variant="caption">—</Typography>}
                      {row.roles.map((r) => (
                        <Chip key={r} label={roleTitle(r)} size="small" variant="outlined" />
                      ))}
                    </Stack>
                  </TableCell>
                  <TableCell>
                    {row.organization_id ? (
                      <Chip size="small" color="info" variant="outlined" label={orgName(row.organization_id)} />
                    ) : (
                      <Typography variant="caption" color="text.disabled">همهٔ داده‌ها</Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {/* فاز ۸۷: تفکیک کاربر موقت/دائمی + سریال */}
                    <Tooltip title={row.serial_number ? `شمارهٔ سریال: ${row.serial_number}` : "بدون سریال"}>
                      <Chip
                        size="small"
                        color={row.token_hours && row.token_hours > 0 ? "warning" : "default"}
                        variant="outlined"
                        label={tokenLifetimeLabel(row.token_hours)}
                      />
                    </Tooltip>
                  </TableCell>
                  <TableCell>
                    <Chip label={meta.label} color={meta.color} size="small" />
                  </TableCell>
                  <TableCell>
                    {row.last_login_at ? formatJalaliDateTime(row.last_login_at) : "—"}
                  </TableCell>
                  {/* فاز ۱۱۱ — عملیات آیکونی در یک خط (به‌جای دکمه‌های چندخطی) */}
                  <TableCell align="center">
                    <Stack direction="row" spacing={0.25} alignItems="center" justifyContent="center" sx={{ flexWrap: "nowrap" }}>
                      {/* فاز ۶۰: ورود واقعی با هویت این کاربر — کل پنل از نقطهٔ نظر او */}
                      <Tooltip title="ورود با هویت این کاربر (کارتابل از نقطهٔ نظر او)">
                        <span>
                          <IconButton
                            size="small"
                            color="primary"
                            disabled={
                              impersonate.isPending ||
                              row.status !== "active" ||
                              row.id === me?.id
                            }
                            onClick={() => impersonate.mutate(row)}
                          >
                            <LoginRoundedIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title="خلاصهٔ حساب (فقط مشاهده)">
                        <IconButton size="small" onClick={() => navigate(`/cartable/${row.id}`)}>
                          <VisibilityRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      {/* فاز ۱۲۰: ویرایش مشخصات کاربر (نام/ایمیل/موبایل/وضعیت دسترسی) */}
                      <Tooltip title="ویرایش کاربر و وضعیت دسترسی">
                        <IconButton size="small" color="primary" onClick={() => setEditTarget(row)}>
                          <EditRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={row.status === "disabled" ? "فعال‌سازی حساب" : "غیرفعال‌سازی حساب"}>
                        <IconButton
                          size="small"
                          color={row.status === "disabled" ? "success" : "default"}
                          onClick={() => {
                            if (window.confirm("تغییر وضعیت این حساب؟")) toggleStatus.mutate(row);
                          }}
                        >
                          {row.status === "disabled" ? (
                            <HowToRegRoundedIcon fontSize="small" />
                          ) : (
                            <BlockRoundedIcon fontSize="small" />
                          )}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="ساخت توکن فعال‌سازی">
                        <IconButton size="small" onClick={() => makeToken.mutate(row)}>
                          <VpnKeyRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="نقش‌ها / سازمان">
                        <IconButton size="small" onClick={() => setRolesTarget(row)}>
                          <ManageAccountsRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="تنظیم توکن/سریال">
                        <IconButton size="small" onClick={() => setAccessTarget(row)}>
                          <TimerRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="بازنشانی رمز عبور">
                        <IconButton size="small" color="warning" onClick={() => setPwTarget(row)}>
                          <LockResetRoundedIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={data?.total ?? 0}
          page={page}
          onPageChange={(_, p) => setPage(p)}
          rowsPerPage={rpp}
          onRowsPerPageChange={(e) => { setPage(0); setRpp(Number(e.target.value)); }}
          rowsPerPageOptions={[10, 20, 50, 100, 200]}
          labelDisplayedRows={({ from, to, count }) => `${from}–${to} از ${count}`}
        />
      </TableContainer>

      <CreateUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onError={setError}
      />

      {/* فاز ۵۲: ویرایش نقش‌های کاربر (نقش‌های سیستمی + سفارشی از /rbac/roles) */}
      <UserRolesDialog
        target={rolesTarget}
        onClose={() => setRolesTarget(null)}
        onError={setError}
      />

      {/* فاز ۸۷: عمر توکن موقت/دائمی + شمارهٔ سریال */}
      <UserAccessDialog
        target={accessTarget}
        onClose={() => setAccessTarget(null)}
        onError={setError}
      />

      {/* فاز ۱۲۰: ویرایش مشخصات کاربر — نام نمایشی/ایمیل/موبایل + وضعیت دسترسی */}
      <EditUserDialog
        target={editTarget}
        onClose={() => setEditTarget(null)}
        onError={setError}
      />

      {/* فاز ۵۲: بازنشانی رمز توسط مدیر (تعیین رمز جدید همان‌جا) */}
      <ResetPasswordDialog
        target={pwTarget}
        onClose={() => setPwTarget(null)}
        onDone={(username, password) => {
          setPwTarget(null);
          setPwResult(`${username}:${password}`);
        }}
        onError={setError}
      />

      <Dialog open={pwResult !== null} onClose={() => setPwResult(null)} maxWidth="sm" fullWidth>
        <DialogTitle>رمز جدید ثبت شد</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            این رمز فقط یک بار نمایش داده می‌شود؛ آن را به کاربر اعلام کنید.
          </Alert>
          <TextField fullWidth multiline value={pwResult ?? ""} InputProps={{ readOnly: true }} />
          <Button sx={{ mt: 1 }} onClick={() => pwResult && navigator.clipboard.writeText(pwResult)}>
            کپی
          </Button>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPwResult(null)}>بستن</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={tokenInfo !== null} onClose={() => setTokenInfo(null)} maxWidth="sm" fullWidth>
        <DialogTitle>توکن فعال‌سازی — {tokenInfo?.username}</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            این توکن فقط یک بار نمایش داده می‌شود. آن را به روش مورد تأیید سازمان برای کاربر ارسال کنید.
            انقضا: {tokenInfo ? formatJalaliDateTime(tokenInfo.expires_at) : ""}
          </Alert>
          <TextField
            fullWidth
            multiline
            value={tokenInfo?.token ?? ""}
            InputProps={{ readOnly: true }}
          />
          <Button
            sx={{ mt: 1 }}
            onClick={() => tokenInfo && navigator.clipboard.writeText(tokenInfo.token)}
          >
            کپی توکن
          </Button>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTokenInfo(null)}>بستن</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function CreateUserDialog({
  open,
  onClose,
  onError,
}: {
  open: boolean;
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [roles, setRoles] = useState<string[]>([]);
  const [organizationId, setOrganizationId] = useState<string>("");
  // فاز ۸۷: عمر توکن (۰ = دائمی) + شمارهٔ سریال
  const [tokenHours, setTokenHours] = useState<number>(0);
  const [serialNumber, setSerialNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  // فاز ۵۲: نقش‌ها از سرور (سیستمی + سفارشی) — نه لیست ثابت
  const rolesQ = useQuery({ queryKey: ["rbac-roles"], queryFn: fetchRoles });
  const roleItems = (rolesQ.data ?? []).map((r) => ({ code: r.code, title: r.title }));
  // فاز ۷۴: انتخاب سازمان برای ایزولاسیون دادهٔ سازمانی
  const orgsQ = useQuery({ queryKey: ["organizations"], queryFn: fetchOrganizations });

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setBusy(true);
    try {
      await createUser({
        username: username.trim(),
        display_name: displayName.trim(),
        email: email.trim() || undefined,
        mobile: mobile.trim() || undefined,
        roles,
        organization_id: organizationId || undefined,
        token_hours: tokenHours > 0 ? tokenHours : null,
        serial_number: serialNumber.trim() || undefined,
      });
      await queryClient.invalidateQueries({ queryKey: ["users"] });
      setUsername("");
      setDisplayName("");
      setEmail("");
      setMobile("");
      setRoles([]);
      setOrganizationId("");
      setTokenHours(0);
      setSerialNumber("");
      onClose();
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
        <DialogTitle>ایجاد حساب جدید</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            حساب جدید «در انتظار فعال‌سازی» ایجاد می‌شود؛ رمز عبور در این مرحله تعیین نمی‌شود.
          </Typography>
          {formError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formError}
            </Alert>
          )}
          <Stack spacing={2} mt={1}>
            <TextField label="نام کاربری" value={username} onChange={(e) => setUsername(e.target.value)} required />
            <TextField label="نام نمایشی" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
            <TextField label="ایمیل (اختیاری)" value={email} onChange={(e) => setEmail(e.target.value)} />
            <TextField label="موبایل (اختیاری)" value={mobile} onChange={(e) => setMobile(e.target.value)} />
            {/* فاز ۷۴: سازمان کاربر — هر منتسب‌شده فقط داده‌های سازمان خودش را می‌بیند */}
            <TextField
              select
              label="سازمان (اختیاری)"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
              helperText="اگر انتخاب شود، کاربر فقط اطلاعات همین سازمان را می‌بیند"
            >
              <MenuItem value="">— بدون سازمان (همهٔ داده‌ها) —</MenuItem>
              {(orgsQ.data ?? []).map((o) => (
                <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>
              ))}
            </TextField>
            {/* فاز ۸۷: عمر توکن — کاربر موقت بعد از ساعات تعیین‌شده از سامانه بیرون می‌آید */}
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="عمر توکن"
                value={tokenHours}
                onChange={(e) => setTokenHours(Number(e.target.value))}
                fullWidth
                helperText="موقت = بعد از این مدت از ورود، نشست منقضی می‌شود"
              >
                {TOKEN_HOURS_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
                ))}
              </TextField>
              <TextField
                label="شمارهٔ سریال (اختیاری)"
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                fullWidth
                slotProps={{ htmlInput: { dir: "ltr" } }}
              />
            </Stack>
            <Box>
              <Typography variant="body2" sx={{ mb: 1 }}>
                نقش‌ها:
              </Typography>
              {(roleItems.length ? roleItems : ROLE_OPTIONS).map((r) => (
                <FormControlLabel
                  key={r.code}
                  control={
                    <Checkbox
                      checked={roles.includes(r.code)}
                      onChange={(e) =>
                        setRoles((prev) =>
                          e.target.checked ? [...prev, r.code] : prev.filter((c) => c !== r.code)
                        )
                      }
                    />
                  }
                  label={r.title}
                />
              ))}
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>انصراف</Button>
          <Button type="submit" variant="contained" disabled={busy}>
            {busy ? "در حال ثبت…" : "ایجاد"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۵۲ - ویرایش نقش‌های کاربر: نقش‌های سیستمی + سفارشی از /rbac/roles
// ---------------------------------------------------------------------------
function UserRolesDialog({
  target,
  onClose,
  onError,
}: {
  target: UserRow | null;
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<string[]>([]);
  const [initialized, setInitialized] = useState<string | null>(null);
  // فاز ۷۴: انتساب سازمان در همین دیالوگ
  const [orgId, setOrgId] = useState<string>("");

  const rolesQ = useQuery({ queryKey: ["rbac-roles"], queryFn: fetchRoles, enabled: target !== null });
  const orgsQ = useQuery({ queryKey: ["organizations"], queryFn: fetchOrganizations, enabled: target !== null });

  if (target && initialized !== target.id) {
    setInitialized(target.id);
    setSelected(target.roles);
    setOrgId(target.organization_id ?? "");
  }

  const save = useMutation({
    mutationFn: async () => {
      await setUserRoles(target!.id, selected);
      // فاز ۷۴: تغییر سازمان فقط وقتی لازم است که مقدار عوض شده باشد
      if (orgId !== (target!.organization_id ?? "")) {
        await updateUserOrganization(target!.id, orgId || null);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      queryClient.invalidateQueries({ queryKey: ["rbac-roles"] });
      onClose();
      setInitialized(null);
    },
    onError: (e) => onError(errDetail(e)),
  });

  const roleItems = rolesQ.data ?? [];

  return (
    <Dialog open={target !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>نقش‌ها و سازمان — {target?.display_name}</DialogTitle>
      <DialogContent>
        {roleItems.map((r) => (
          <FormControlLabel
            key={r.code}
            control={
              <Checkbox
                checked={selected.includes(r.code)}
                onChange={(e) =>
                  setSelected((prev) =>
                    e.target.checked ? [...prev, r.code] : prev.filter((c) => c !== r.code)
                  )
                }
              />
            }
            label={`${r.title} (${r.code})`}
          />
        ))}
        {roleItems.length === 0 && <Typography variant="body2">در حال دریافت نقش‌ها…</Typography>}

        {/* فاز ۷۴: سازمان کاربر — هر منتسب‌شده فقط داده‌های سازمان خودش را می‌بیند */}
        <TextField
          select
          fullWidth
          size="small"
          sx={{ mt: 2 }}
          label="سازمان کاربر"
          value={orgId}
          onChange={(e) => setOrgId(e.target.value)}
          helperText="خالی = همهٔ داده‌ها؛ با انتخاب سازمان، کاربر فقط اطلاعات همان سازمان را می‌بیند"
        >
          <MenuItem value="">— بدون سازمان (همهٔ داده‌ها) —</MenuItem>
          {(orgsQ.data ?? []).map((o) => (
            <MenuItem key={o.id} value={o.id}>{o.name}</MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            onClose();
            setInitialized(null);
          }}
        >
          انصراف
        </Button>
        <Button variant="contained" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "در حال ذخیره…" : "ذخیره"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۸۷ — عمر توکن کاربر (موقت/دائمی) + شمارهٔ سریال: تفکیک دسترسی موقت و
// دائمی در مدیریت کاربران. تغییر عمر توکن، نشست‌های فعلی کاربر را هم باطل می‌کند.
// ---------------------------------------------------------------------------
function UserAccessDialog({
  target,
  onClose,
  onError,
}: {
  target: UserRow | null;
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [tokenHours, setTokenHours] = useState<number>(0);
  const [serialNumber, setSerialNumber] = useState<string>("");
  const [initialized, setInitialized] = useState<string | null>(null);

  if (target && initialized !== target.id) {
    setInitialized(target.id);
    setTokenHours(target.token_hours && target.token_hours > 0 ? target.token_hours : 0);
    setSerialNumber(target.serial_number ?? "");
  }

  const save = useMutation({
    mutationFn: () =>
      updateUserAccess(target!.id, {
        token_hours: tokenHours,
        serial_number: serialNumber.trim(),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      onClose();
      setInitialized(null);
    },
    onError: (e) => onError(errDetail(e)),
  });

  return (
    <Dialog open={target !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>تنظیمات توکن — {target?.username}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <TextField
            select
            fullWidth
            label="عمر توکن"
            value={tokenHours}
            onChange={(e) => setTokenHours(Number(e.target.value))}
            helperText="کاربر موقت بعد از این مدت از ورود، حتی با refresh هم بیرون می‌آید"
          >
            {TOKEN_HOURS_OPTIONS.map((o) => (
              <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>
            ))}
          </TextField>
          <TextField
            fullWidth
            label="شمارهٔ سریال (اختیاری)"
            value={serialNumber}
            onChange={(e) => setSerialNumber(e.target.value)}
            slotProps={{ htmlInput: { dir: "ltr" } }}
            helperText="برای تفکیک کاربران با توکنِ سریال‌دار؛ خالی = بدون سریال"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            onClose();
            setInitialized(null);
          }}
        >
          انصراف
        </Button>
        <Button variant="contained" disabled={save.isPending} onClick={() => save.mutate()}>
          {save.isPending ? "در حال ذخیره…" : "ذخیره"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۱۲۰ - ویرایش کاربر توسط مدیر سامانه: نام نمایشی، ایمیل، موبایل و
// وضعیت دسترسی (فعال/در انتظار فعال‌سازی/غیرفعال). تغییر وضعیت نشست‌های
// فعلی کاربر را باطل می‌کند (backend: auth_version += 1).
// ---------------------------------------------------------------------------
function EditUserDialog({
  target,
  onClose,
  onError,
}: {
  target: UserRow | null;
  onClose: () => void;
  onError: (msg: string) => void;
}) {
  const queryClient = useQueryClient();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
  const [status, setStatus] = useState<string>("active");
  const [initialized, setInitialized] = useState<string | null>(null);

  if (target && initialized !== target.id) {
    setInitialized(target.id);
    setDisplayName(target.display_name ?? "");
    setEmail(target.email ?? "");
    setMobile(target.mobile ?? "");
    setStatus(target.status ?? "active");
  }

  const save = useMutation({
    mutationFn: () =>
      updateUserFields(target!.id, {
        display_name: displayName.trim(),
        email: email.trim(),
        mobile: mobile.trim(),
        status,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
      onClose();
      setInitialized(null);
    },
    onError: (e) => onError(errDetail(e)),
  });

  return (
    <Dialog open={target !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>ویرایش کاربر — {target?.username}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <TextField
            label="نام نمایشی"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
          <TextField
            label="ایمیل"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            slotProps={{ htmlInput: { dir: "ltr" } }}
            helperText="خالی گذاشتن = حذف ایمیل"
          />
          <TextField
            label="موبایل"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            slotProps={{ htmlInput: { dir: "ltr" } }}
            helperText="خالی گذاشتن = حذف موبایل"
          />
          <TextField
            select
            fullWidth
            label="وضعیت دسترسی"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            helperText="غیرفعال/در انتظار فعال‌سازی = کاربر نمی‌تواند وارد شود؛ تغییر وضعیت نشست‌های فعلی را باطل می‌کند"
          >
            {Object.entries(STATUS_META).map(([code, meta]) => (
              <MenuItem key={code} value={code}>{meta.label}</MenuItem>
            ))}
          </TextField>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button
          onClick={() => {
            onClose();
            setInitialized(null);
          }}
        >
          انصراف
        </Button>
        <Button
          variant="contained"
          disabled={displayName.trim().length === 0 || save.isPending}
          onClick={() => save.mutate()}
        >
          {save.isPending ? "در حال ذخیره…" : "ذخیره"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// فاز ۵۲ - بازنشانی رمز عبور کاربر توسط مدیر (تعیین رمز جدید در همین دیالوگ)
// ---------------------------------------------------------------------------
function ResetPasswordDialog({
  target,
  onClose,
  onDone,
  onError,
}: {
  target: UserRow | null;
  onClose: () => void;
  onDone: (username: string, password: string) => void;
  onError: (msg: string) => void;
}) {
  const [newPw, setNewPw] = useState("");
  const [mustChange, setMustChange] = useState(false);

  const reset = useMutation({
    mutationFn: () => resetUserPassword(target!.id, newPw, mustChange),
    onSuccess: () => {
      onDone(target!.username, newPw);
      setNewPw("");
      setMustChange(false);
    },
    onError: (e) => onError(errDetail(e)),
  });

  return (
    <Dialog open={target !== null} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>بازنشانی رمز — {target?.username}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          <TextField
            label="رمز عبور جدید (حداقل ۸ نویسه)"
            type="text"
            value={newPw}
            onChange={(e) => setNewPw(e.target.value)}
          />
          <FormControlLabel
            control={<Checkbox checked={mustChange} onChange={(e) => setMustChange(e.target.checked)} />}
            label="کاربر در ورود بعدی مجبور به تغییر رمز شود"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>انصراف</Button>
        <Button
          variant="contained"
          color="warning"
          disabled={newPw.length < 8 || reset.isPending}
          onClick={() => reset.mutate()}
        >
          {reset.isPending ? "در حال ثبت…" : "بازنشانی"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
