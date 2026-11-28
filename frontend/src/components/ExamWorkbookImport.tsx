import { useState } from "react";
import { Alert, Button, Stack, Typography } from "@mui/material";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient, errDetail } from "../api/client";

type RowMessage = { row: number; message: string };
type Preview = {
  items: { row: number; prompt: string; points: number }[];
  errors: RowMessage[];
  warnings: RowMessage[];
  imported: number;
};

export default function ExamWorkbookImport({ examId }: { examId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const query = useQueryClient();
  const upload = useMutation({
    mutationFn: async ({ input, confirm }: { input: File; confirm: boolean }) => {
      const form = new FormData();
      form.append("file", input);
      form.append("confirm", String(confirm));
      return (await apiClient.post<Preview>(`/academy/instructor/exams/${examId}/questions/workbook`, form)).data;
    },
    onSuccess: (result) => {
      if (result.imported) {
        setFile(null);
        void query.invalidateQueries({ queryKey: ["exam-questions", examId] });
        void query.invalidateQueries({ queryKey: ["exams"] });
      }
    },
  });
  const preview = upload.data;
  return (
    <Stack spacing={1}>
      <Typography fontWeight={700}>ورود بانک سؤال از اکسل</Typography>
      <Typography variant="body2">شیت Questions را با ستون‌های زیر آماده کنید. شماره گزینه صحیح از ۱ شروع می‌شود.</Typography>
      <Typography variant="caption" dir="ltr" sx={{ overflowWrap: "anywhere" }}>
        type, question, option1, option2, option3, option4, correct, score, explanation, category
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button href={`${import.meta.env.BASE_URL}exam-questions-template.xlsx`} download>دریافت قالب اکسل</Button>
        <Button component="label" variant="outlined" disabled={upload.isPending}>
          {file?.name ?? "انتخاب فایل اکسل"}
          <input hidden type="file" accept=".xlsx" onChange={(event) => {
            setFile(event.target.files?.[0] ?? null);
            event.target.value = "";
            upload.reset();
          }} />
        </Button>
        <Button disabled={!file || upload.isPending}
          onClick={() => file && upload.mutate({ input: file, confirm: false })}>پیش‌نمایش</Button>
        {preview && !preview.errors.length && !!preview.items.length && !preview.imported && (
          <Button variant="contained" disabled={!file || upload.isPending}
            onClick={() => file && upload.mutate({ input: file, confirm: true })}>تأیید ورود</Button>
        )}
      </Stack>
      {upload.error && <Alert severity="error">{errDetail(upload.error)}</Alert>}
      {!!preview?.imported && <Alert severity="success">{preview.imported} سؤال ثبت شد.</Alert>}
      {preview && !preview.imported && (
        <>
          {preview.errors.map((issue) => <Alert key={issue.row} severity="error">ردیف {issue.row} — {issue.message}</Alert>)}
          {preview.warnings.map((issue) => <Alert key={issue.row} severity="warning">ردیف {issue.row} — {issue.message}</Alert>)}
          {preview.items.map((item) => <Typography key={item.row} variant="body2">{item.row}. {item.prompt} ({item.points} امتیاز)</Typography>)}
        </>
      )}
    </Stack>
  );
}
