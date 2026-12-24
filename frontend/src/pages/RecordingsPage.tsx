/**
 * فاز ۱۳۷ — بخش ۴-۴ و ۵-۳ سند: مدیریت فایل ضبط و متن جلسه در پنل.
 *
 * - فهرست ضبط‌های مجاز من (طرفین تماس) + ضبط‌های پرونده با شناسهٔ پرونده.
 * - پخش صوتی/تصویری با بلیت کوتاه‌مدت HMAC (بدون URL عمومی؛ audit سمت سرور).
 * - وضعیت رضایت + مدت + تاریخ هر ضبط.
 * - متن جلسه: پیش‌نویس/در انتظار تأیید/تأییدشده؛ ویرایش مشاور؛ تأیید نهایی.
 * - تاریخچهٔ دسترسی در سطح مجاز.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import PlayCircleOutlineRoundedIcon from "@mui/icons-material/PlayCircleOutlineRounded";
import SaveRoundedIcon from "@mui/icons-material/SaveRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import { errDetail } from "../api/client";
import { formatJalaliDateTime } from "../utils/jalali";
import {
  approveTranscript,
  editTranscript,
  fetchAccessLog,
  fetchCaseRecordings,
  fetchMyRecordings,
  fetchRecordingBlob,
  fetchTranscript,
  type AccessLogRow,
  type RecordingDto,
  type TranscriptDto,
} from "../api/recordings";

const STATUS_LABEL: Record<string, string> = {
  recording: "در حال ضبط",
  completed: "کامل",
  interrupted: "ناقص (قطع ارتباط)",
  discarded: "دورانداخته",
  expired: "منقضی (حذف‌شده)",
};

const TRANSCRIPT_LABEL: Record<string, string> = {
  draft: "پیش‌نویس",
  pending_review: "در انتظار تأیید",
  approved: "تأییدشده",
};

function fmtDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m ? `${m}:${String(s).padStart(2, "0")}` : `${s} ثانیه`;
}

export default function RecordingsPage() {
  const mine = useQuery({ queryKey: ["recordings-mine"], queryFn: fetchMyRecordings });
  const [caseId, setCaseId] = useState("");
  const [caseRows, setCaseRows] = useState<RecordingDto[] | null>(null);
  const [caseError, setCaseError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [player, setPlayer] = useState<{ url: string; mime: string; title: string } | null>(null);
  const [accessRows, setAccessRows] = useState<{ rows: AccessLogRow[]; rec: RecordingDto } | null>(null);
  const [transcript, setTranscript] = useState<TranscriptDto | null>(null);
  const [transcriptDraft, setTranscriptDraft] = useState("");
  const [transcriptBusy, setTranscriptBusy] = useState(false);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(t);
  }, [notice]);

  const openPlayer = useCallback(async (rec: RecordingDto) => {
    if (!rec.file_id) return;
    try {
      const url = await fetchRecordingBlob(rec.file_id, rec.mime);
      setPlayer({ url, mime: rec.mime, title: `ضبط جلسه — ${formatJalaliDateTime(rec.started_at ?? "")}` });
    } catch (e) {
      setNotice(errDetail(e));
    }
  }, []);

  const openTranscript = useCallback(async (rec: RecordingDto) => {
    if (!rec.transcript_id) {
      setNotice("متن این ضبط هنوز ساخته نشده است — پس از اجرای job ترنسکریپت در دسترس می‌شود");
      return;
    }
    try {
      const tr = await fetchTranscript(rec.transcript_id);
      setTranscript(tr);
      setTranscriptDraft(tr.full_text ?? "");
    } catch (e) {
      setNotice(errDetail(e));
    }
  }, []);

  const saveTranscript = useCallback(
    async (submit: boolean, approve = false) => {
      if (!transcript) return;
      setTranscriptBusy(true);
      try {
        if (approve) {
          setTranscript(await approveTranscript(transcript.id));
          setNotice("متن جلسه تأیید و به پرونده متصل شد");
        } else {
          setTranscript(await editTranscript(transcript.id, { full_text: transcriptDraft, submit }));
          setNotice(submit ? "متن برای تأیید ارسال شد" : "پیش‌نویس ذخیره شد");
        }
      } catch (e) {
        setNotice(errDetail(e));
      }
      setTranscriptBusy(false);
    },
    [transcript, transcriptDraft],
  );

  const openAccessLog = useCallback(async (rec: RecordingDto) => {
    try {
      setAccessRows({ rows: await fetchAccessLog(rec.id), rec });
    } catch (e) {
      setNotice(errDetail(e));
    }
  }, []);

  const loadCase = useCallback(async () => {
    setCaseError(null);
    setCaseRows(null);
    if (!caseId.trim()) return;
    try {
      setCaseRows(await fetchCaseRecordings(caseId.trim()));
    } catch (e) {
      setCaseError(errDetail(e));
    }
  }, [caseId]);

  const rows = useMemo<RecordingDto[]>(() => caseRows ?? (mine.data ?? []), [caseRows, mine.data]);

  return (
    <Paper sx={{ p: { xs: 2, md: 3 }, maxWidth: 1080, mx: "auto" }}>
      <Typography variant="h5" fontWeight={800} sx={{ mb: 0.5 }}>
        جلسات و ضبط‌ها
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        فایل ضبط فقط برای افراد مجاز و با پیوند زمان‌دار قابل پخش است؛ همهٔ دسترسی‌ها ثبت می‌شود. متن جلسه پیش‌نویس است تا تأیید مشاور.
      </Typography>

      {notice && (
        <Alert severity="info" sx={{ mb: 2 }} onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 2 }}>
        <TextField
          size="small"
          label="شناسهٔ پرونده (برای دیدن همهٔ ضبط‌های پرونده)"
          value={caseId}
          onChange={(e) => setCaseId(e.target.value)}
          sx={{ flexGrow: 1, maxWidth: 460 }}
        />
        <Button variant="outlined" onClick={() => void loadCase()} disabled={!caseId.trim()}>
          نمایش ضبط‌های پرونده
        </Button>
        {caseRows !== null && (
          <Button
            onClick={() => {
              setCaseRows(null);
              setCaseId("");
            }}
          >
            بازگشت به فهرست من
          </Button>
        )}
      </Stack>
      {caseError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {caseError}
        </Alert>
      )}

      <TableContainer>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>تاریخ شروع</TableCell>
              <TableCell>نوع</TableCell>
              <TableCell>مدت</TableCell>
              <TableCell>وضعیت</TableCell>
              <TableCell>رضایت</TableCell>
              <TableCell>متن جلسه</TableCell>
              <TableCell align="center">کنش‌ها</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7}>
                  <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                    {mine.isLoading ? "در حال بارگذاری…" : "ضبطی برای نمایش نیست — ضبط از داخل تماس و با رضایت دو طرف آغاز می‌شود."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((rec) => (
              <TableRow key={rec.id} hover>
                <TableCell>{formatJalaliDateTime(rec.started_at ?? "")}</TableCell>
                <TableCell>{rec.media === "video" ? "تصویری" : "صوتی"}</TableCell>
                <TableCell>{fmtDuration(rec.duration_sec || 0)}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    color={rec.status === "completed" ? "success" : rec.status === "recording" ? "warning" : "default"}
                    label={STATUS_LABEL[rec.status] ?? rec.status}
                  />
                </TableCell>
                <TableCell>
                  {rec.consent ? (
                    <Chip
                      size="small"
                      color={rec.consent.can_record ? "success" : "warning"}
                      label={rec.consent.can_record ? "دوطرف موافق" : "بلاک"}
                    />
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell>
                  {rec.transcript_id ? (
                    <Chip size="small" variant="outlined" label={TRANSCRIPT_LABEL[rec.transcript_status ?? "draft"] ?? "—"} />
                  ) : (
                    "—"
                  )}
                </TableCell>
                <TableCell align="center">
                  <Stack direction="row" spacing={0.5} justifyContent="center">
                    <Tooltip title="پخش">
                      <span>
                        <IconButton size="small" disabled={!rec.file_id || rec.status !== "completed"} onClick={() => void openPlayer(rec)}>
                          <PlayCircleOutlineRoundedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="متن جلسه">
                      <span>
                        <IconButton size="small" onClick={() => void openTranscript(rec)}>
                          <SaveRoundedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title="تاریخچهٔ دسترسی">
                      <span>
                        <IconButton size="small" onClick={() => void openAccessLog(rec)}>
                          <HistoryRoundedIcon fontSize="small" />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* پخش امن */}
      <Dialog open={!!player} onClose={() => setPlayer(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>{player?.title}</DialogTitle>
        <DialogContent>
          {player && player.mime.startsWith("video") ? (
            <Box component="video" src={player.url} controls sx={{ width: "100%", borderRadius: 2, bgcolor: "#000" }} />
          ) : (
            player && <Box component="audio" src={player.url} controls sx={{ width: "100%" }} />
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPlayer(null)}>بستن</Button>
        </DialogActions>
      </Dialog>

      {/* ویرایش/تأیید متن جلسه */}
      <Dialog open={!!transcript} onClose={() => setTranscript(null)} maxWidth="md" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>متن جلسه — {transcript ? TRANSCRIPT_LABEL[transcript.status] : ""}</DialogTitle>
        <DialogContent dividers>
          {transcript?.status === "approved" ? (
            <Typography sx={{ whiteSpace: "pre-line", lineHeight: 2 }}>{transcript.full_text ?? "—"}</Typography>
          ) : (
            <TextField
              fullWidth
              multiline
              minRows={10}
              value={transcriptDraft}
              onChange={(e) => setTranscriptDraft(e.target.value)}
              placeholder="متن تولیدشده را ویرایش کنید (متن تأییدشده ملاک پرونده است)"
            />
          )}
          {!!transcript?.segments?.length && (
            <Box sx={{ mt: 2, maxHeight: 220, overflow: "auto" }}>
              {transcript.segments.map((seg, i) => (
                <Typography key={i} variant="body2" sx={{ borderBottom: "1px dashed #e0e0e0", py: 0.5 }}>
                  [{Math.floor(seg.start_ms / 1000)}s] {seg.speaker ? `${seg.speaker}: ` : ""}
                  {seg.text}
                </Typography>
              ))}
            </Box>
          )}
          {transcript?.engine && (
            <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: "block" }}>
              موتور: {transcript.engine} — متن هوش مصنوعی بدون تأیید مشاور ملاک پرونده نیست.
            </Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTranscript(null)}>بستن</Button>
          {transcript && transcript.status !== "approved" && (
            <>
              <Button disabled={transcriptBusy} onClick={() => void saveTranscript(false)}>
                ذخیرهٔ پیش‌نویس
              </Button>
              <Button disabled={transcriptBusy} variant="outlined" onClick={() => void saveTranscript(true)}>
                ارسال برای تأیید
              </Button>
              <Button
                disabled={transcriptBusy || !(transcript.full_text || transcriptDraft.trim())}
                variant="contained"
                startIcon={<CheckCircleRoundedIcon />}
                onClick={() => void saveTranscript(false, true)}
              >
                تأیید نهایی
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>

      {/* تاریخچهٔ دسترسی */}
      <Dialog open={!!accessRows} onClose={() => setAccessRows(null)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>تاریخچهٔ دسترسی ضبط</DialogTitle>
        <DialogContent dividers>
          {accessRows?.rows.length === 0 && <Typography variant="body2">رخدادی ثبت نشده است.</Typography>}
          {accessRows?.rows.map((r, i) => (
            <Typography key={i} variant="body2" sx={{ py: 0.5, borderBottom: "1px dashed #e0e0e0" }}>
              {formatJalaliDateTime(r.created_at ?? "")} — {r.action} {r.result !== "success" ? `(${r.result})` : ""}
            </Typography>
          ))}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAccessRows(null)}>بستن</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
