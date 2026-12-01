import { sampleMedia, useLessonProgress } from "./useLessonProgress";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from "@mui/material";
import { useEffect, useRef, useState } from "react";
import { type AcademyMaterial, fetchMaterialLink, fetchMaterials, markWatched } from "../academy";

export default function AcademyLessonMaterials({ sessionId, watched, onClose }: {
  sessionId: string; watched?: boolean; onClose: () => void;
}) {
  const [completed, setCompleted] = useState(watched);
  const [items, setItems] = useState<AcademyMaterial[] | null>(null);
  const [player, setPlayer] = useState<{ url: string; item: AcademyMaterial } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const media = useRef<HTMLMediaElement | null>(null);
  useLessonProgress(sessionId, watched !== undefined && !!player, () => sampleMedia(media.current), setError);
  useEffect(() => {
    let active = true;
    fetchMaterials(sessionId).then((result) => {
      if (active) setItems(result.items);
    }).catch((err: Error) => {
      if (active) setError(err.message);
    });
    return () => { active = false; };
  }, [sessionId]);

  async function open(item: AcademyMaterial, download: boolean) {
    setBusy(true);
    setError("");
    try {
      const { url } = await fetchMaterialLink(item.id, download);
      if (download) {
        const link = document.createElement("a");
        link.href = url;
        link.download = item.filename;
        link.rel = "noreferrer";
        link.click();
      } else if (item.source_type === "external_link" || item.media_type === "application/pdf") {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.click();
      } else {
        setPlayer({ url, item });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "دریافت فایل ناموفق بود");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle>فایل‌های جلسه</DialogTitle>
      <DialogContent>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          {items === null && !error && <Typography>در حال دریافت فایل‌ها…</Typography>}
          {items?.length === 0 && <Typography>فایلی برای این جلسه در دسترس نیست.</Typography>}
          {player?.item.media_type.startsWith("image/") && <Box component="img" src={player.url} alt={player.item.title}
            sx={{ maxWidth: "100%", maxHeight: "65vh", objectFit: "contain" }} />}
          {player && !player.item.media_type.startsWith("image/") && (player.item.media_type.startsWith("video/")
            ? <Box component="video" ref={(node: HTMLVideoElement | null) => { media.current = node; }} key={player.url} src={player.url} controls autoPlay
                controlsList={player.item.can_download ? undefined : "nodownload"} sx={{ width: "100%", maxHeight: "65vh" }} />
            : <Box component="audio" ref={(node: HTMLAudioElement | null) => { media.current = node; }} key={player.url} src={player.url} controls autoPlay
                controlsList={player.item.can_download ? undefined : "nodownload"} sx={{ width: "100%" }} />)}
          {items?.map((item) => (
            <Stack key={item.id} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
              <Box sx={{ flex: 1, overflowWrap: "anywhere" }}>
                <Typography fontWeight={700}>{item.title || item.filename}</Typography>
                {item.description && <Typography variant="body2" color="text.secondary">{item.description}</Typography>}
                {item.is_preview && <Typography variant="caption" color="primary">پیش‌نمایش</Typography>}
              </Box>
              {item.can_view && (
                <Button disabled={busy} onClick={() => void open(item, false)}>
                  {item.source_type === "external_link" ? "باز کردن پیوند" : /^(video|audio)\//.test(item.media_type) ? "پخش" : "مشاهده"}
                </Button>
              )}
              {item.can_download && <Button disabled={busy} onClick={() => void open(item, true)}>دانلود</Button>}
            </Stack>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        {completed !== undefined && (
          <Button disabled={busy} onClick={() => {
            setBusy(true);
            setError("");
            void markWatched(sessionId, !completed)
              .then(() => setCompleted(!completed))
              .catch((err: Error) => setError(err.message))
              .finally(() => setBusy(false));
          }}>
            {completed ? "بازگرداندن به دیده‌نشده" : "علامت‌گذاری انجام شد"}
          </Button>
        )}
        <Button onClick={onClose}>بستن</Button>
      </DialogActions>
    </Dialog>
  );
}
