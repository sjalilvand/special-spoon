/**
 * فاز ۱۳۸ — بخش ۹ سند اجرایی: صندوق پیام مدیر.
 * معیار تحویل: «مدیر بتواند وضعیت ارسال پیام‌ها را مشاهده و خطاهای ارسال را پیگیری کند»
 * — وضعیت هر پیامک/ایمیل صف‌شده، شمار تلاش، آخرین خطا، خلاصهٔ هر کانال و
 * تلاش مجدد دستی (job خودکار هر ۱۵ دقیقه هم تلاش مجدد دارد).
 */
import { useCallback, useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Chip,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ReplayRoundedIcon from "@mui/icons-material/ReplayRounded";
import { errDetail } from "../api/client";
import { formatJalaliDateTime } from "../utils/jalali";
import {
  fetchAdminOutbox,
  retryOutboxMessage,
  type OutboxRow,
} from "../api/notifications";

const STATUS_LABEL: Record<string, string> = {
  pending: "در صف",
  sent: "ارسال‌شده",
  failed: "خطا",
  disabled: "کانال خاموش",
};

export default function AdminOutboxPage() {
  const [channel, setChannel] = useState<"sms" | "email">("sms");
  const [status, setStatus] = useState<string | undefined>(undefined);
  const [notice, setNotice] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const q = useQuery({
    queryKey: ["admin-outbox", channel, status ?? "all"],
    queryFn: () => fetchAdminOutbox(channel, status),
    refetchInterval: 30000,
  });

  const doRetry = useCallback(async (row: OutboxRow) => {
    setRetrying(row.id);
    try {
      await retryOutboxMessage(row.channel, row.id);
      setNotice("پیام به صف ارسال برگشت — در چرخهٔ بعدی job ارسال می‌شود");
      await q.refetch();
    } catch (e) {
      setNotice(errDetail(e));
    }
    setRetrying(null);
  }, [q]);

  const summary = q.data?.summary;

  return (
    <Paper sx={{ p: { xs: 2, md: 3 }, maxWidth: 1080, mx: "auto" }}>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 0.5 }}>
        صندوق پیام — وضعیت ارسال
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        همهٔ پیامک‌ها و ایمیل‌های صف‌شدهٔ سامانه با وضعیت، شمار تلاش و آخرین خطا. تلاش مجدد خودکار در job هر ۱۵ دقیقه انجام می‌شود؛ دکمهٔ تلاش مجدد برای موارد گیرکرده است.
      </Typography>

      {notice && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <Stack direction="row" spacing={2} alignItems="center" sx={{ mb: 2, flexWrap: "wrap" }}>
        <ToggleButtonGroup size="small" exclusive value={channel} onChange={(_e, v) => v && setChannel(v)}>
          <ToggleButton value="sms">پیامک</ToggleButton>
          <ToggleButton value="email">ایمیل</ToggleButton>
        </ToggleButtonGroup>
        <ToggleButtonGroup size="small" value={status ?? "all"} exclusive onChange={(_e, v) => setStatus(v === "all" ? undefined : v)}>
          <ToggleButton value="all">همه</ToggleButton>
          <ToggleButton value="pending">در صف</ToggleButton>
          <ToggleButton value="sent">ارسال‌شده</ToggleButton>
          <ToggleButton value="failed">خطا</ToggleButton>
          <ToggleButton value="disabled">کانال خاموش</ToggleButton>
        </ToggleButtonGroup>
        <Button startIcon={<RefreshRoundedIcon />} onClick={() => void q.refetch()}>
          بازخوانی
        </Button>
        {summary && (
          <Stack direction="row" spacing={0.5} sx={{ flexWrap: "wrap" }}>
            <Chip size="small" label={`پیامک: ${summary.sms.pending} در صف / ${summary.sms.failed} خطا`} variant="outlined" />
            <Chip size="small" label={`ایمیل: ${summary.email.pending} در صف / ${summary.email.failed} خطا`} variant="outlined" />
          </Stack>
        )}
      </Stack>

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>زمان ساخت</TableCell>
              <TableCell>گیرنده</TableCell>
              <TableCell>متن / موضوع</TableCell>
              <TableCell>پروایدر</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>تلاش</TableCell>
              <TableCell>آخرین خطا</TableCell>
              <TableCell align="center">کنش</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {(q.data?.items ?? []).length === 0 && (
              <TableRow>
                <TableCell colSpan={8}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                    {q.isLoading ? "در حال بارگذاری…" : "پیامی در این فیلتر نیست."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {(q.data?.items ?? []).map((row) => (
              <TableRow key={row.id} hover>
                <TableCell>{formatJalaliDateTime(row.created_at ?? "")}</TableCell>
                <TableCell dir="ltr">{row.recipient}</TableCell>
                <TableCell sx={{ maxWidth: 260 }}>
                  {row.subject && <Typography variant="caption" display="block" fontWeight={700}>{row.subject}</Typography>}
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {row.body}
                  </Typography>
                </TableCell>
                <TableCell>{row.provider}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    color={row.status === "sent" ? "success" : row.status === "failed" ? "error" : row.status === "pending" ? "warning" : "default"}
                    label={STATUS_LABEL[row.status] ?? row.status}
                  />
                </TableCell>
                <TableCell>{row.attempts}</TableCell>
                <TableCell sx={{ maxWidth: 180 }}>
                  <Tooltip title={row.last_error ?? ""}>
                    <Typography variant="caption" color="error.main" sx={{ display: "block", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {row.last_error ?? "—"}
                    </Typography>
                  </Tooltip>
                </TableCell>
                <TableCell align="center">
                  {row.status !== "sent" && row.status !== "disabled" && (
                    <Tooltip title="تلاش مجدد">
                      <span>
                        <Button size="small" startIcon={<ReplayRoundedIcon />} disabled={retrying === row.id} onClick={() => void doRetry(row)}>
                          تلاش مجدد
                        </Button>
                      </span>
                    </Tooltip>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Paper>
  );
}
