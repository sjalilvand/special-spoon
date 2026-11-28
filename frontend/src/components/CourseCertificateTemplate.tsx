import { useEffect, useState } from "react";
import { Alert, Button, Paper, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiClient, errDetail } from "../api/client";

const labels = { holder: "نام هنرجو", course: "عنوان دوره", date: "تاریخ شمسی", score: "نمره", serial: "شماره گواهی", qr: "QR استعلام" };
type Field = { x: number; y: number; size: number };
type Positions = Record<keyof typeof labels, Field>;

export default function CourseCertificateTemplate({ courseId }: { courseId: string }) {
  const endpoint = `/academy/instructor/courses/${courseId}/certificate-template`;
  const [file, setFile] = useState<File | null>(null);
  const [positions, setPositions] = useState<Positions | null>(null);
  const [preview, setPreview] = useState<string>();
  const saved = useQuery({
    queryKey: ["academy-template", courseId],
    queryFn: async () => (await apiClient.get<{ positions: Positions; has_template: boolean }>(endpoint)).data,
  });
  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) { setPreview(undefined); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const current = positions ?? saved.data?.positions;
  const upload = useMutation({
    mutationFn: async () => {
      if (!file || !current) return;
      const body = new FormData();
      body.append("file", file);
      body.append("positions", JSON.stringify(current));
      await apiClient.post(endpoint, body);
    },
    onSuccess: () => { setFile(null); void saved.refetch(); },
  });

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Typography fontWeight={700}>قالب PDF گواهی دوره</Typography>
        {saved.error && <Alert severity="error">{errDetail(saved.error)}</Alert>}
        {upload.error && <Alert severity="error">{errDetail(upload.error)}</Alert>}
        {upload.isSuccess && <Alert severity="success">قالب برای گواهی‌های بعدی ذخیره شد.</Alert>}
        <Typography variant="body2">
          PDF تک‌صفحه‌ای، PNG یا JPG تا ۵ مگابایت. X از چپ و Y از بالا، بر حسب درصد. اندازه بر حسب پوینت است.
        </Typography>
        {saved.data?.has_template && <Typography variant="body2">قالب اختصاصی فعال است.</Typography>}
        <Button component="label" variant="outlined">
          {file?.name ?? "انتخاب فایل قالب"}
          <input hidden type="file" accept=".png,.jpg,.jpeg,.pdf" onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            event.target.value = "";
            upload.reset();
          }} />
        </Button>
        {preview && <img alt="پیش‌نمایش زمینه گواهی" src={preview} style={{ maxWidth: "100%", maxHeight: 300, objectFit: "contain" }} />}
        {current && (Object.keys(labels) as (keyof typeof labels)[]).map((name) => (
          <Stack key={name} spacing={1}>
            <Typography variant="body2">{labels[name]}</Typography>
            <Stack direction="row" spacing={1}>
              {(["x", "y", "size"] as const).map((key) => (
                <TextField key={key} size="small" type="number" label={key === "size" ? "اندازه" : key.toUpperCase()}
                  value={current[name][key]} onChange={(event) => setPositions({
                    ...current, [name]: { ...current[name], [key]: Number(event.target.value) },
                  })} />
              ))}
            </Stack>
          </Stack>
        ))}
        <Button type="button" variant="contained" disabled={!file || !current || upload.isPending}
          onClick={() => upload.mutate()}>ذخیره قالب PDF</Button>
      </Stack>
    </Paper>
  );
}
