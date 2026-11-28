import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { fetchLessonPage, markWatched } from "../academy";
import { useLessonProgress } from "./useLessonProgress";

export default function AcademyLessonPage({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const [page, setPage] = useState<Awaited<ReturnType<typeof fetchLessonPage>> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  useLessonProgress(sessionId, !!page?.can_track && !busy, () => percent, setError);

  useEffect(() => {
    let active = true;
    fetchLessonPage(sessionId).then((result) => {
      if (active) setPage(result);
    }).catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [sessionId]);

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>{page?.title ?? "صفحه آموزشی"}</DialogTitle>
      <DialogContent onScroll={(event) => {
        const { scrollTop, scrollHeight, clientHeight } = event.currentTarget;
        const available = scrollHeight - clientHeight;
        if (available > 0) setPercent(Math.min(99, Math.floor(scrollTop * 100 / available)));
      }}>
        {error && <Alert severity="error">{error}</Alert>}
        {!page && !error && <Typography>در حال دریافت…</Typography>}
        {page && <Box component="article" dir="rtl" dangerouslySetInnerHTML={{ __html: page.body_html }}
          sx={{ overflowWrap: "anywhere", lineHeight: 2, "& img": { maxWidth: "100%" },
            "& table": { borderCollapse: "collapse", maxWidth: "100%" }, "& td, & th": { border: "1px solid", p: 1 } }} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>بستن</Button>
        {page?.can_track && <Button disabled={busy} variant="contained" onClick={() => {
          setBusy(true);
          void markWatched(sessionId, true).then(onClose).catch((err: Error) => { setError(err.message); setBusy(false); });
        }}>تکمیل مطالعه</Button>}
      </DialogActions>
    </Dialog>
  );
}
