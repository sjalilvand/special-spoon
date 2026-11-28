import ExamWorkbookImport from "../components/ExamWorkbookImport";
import { useState } from "react";
import { Alert, Box, Button, Divider, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errDetail } from "../api/client";

type Item = { id: string; title: string };
type TeachingCourse = Item & { sessions: Item[]; exams: Item[] };
type DownloadAccess = "staff" | "enrolled" | "viewers";
type Material = { id: string; filename: string; download_access: DownloadAccess };

const accessChoices = {
  staff: "مدیر و مدرس",
  enrolled: "ثبت‌نام‌کنندگان",
  viewers: "همه بینندگان مجاز جلسه",
};

function MaterialEditor({ sessionId }: { sessionId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const [access, setAccess] = useState<DownloadAccess>("staff");
  const client = useQueryClient();
  const key = ["academy-materials", sessionId];
  const base = `/academy/sessions/${sessionId}/materials`;
  const materials = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<{ items: Material[] }>(base)).data.items,
  });
  const files = useMutation({
    mutationFn: async (action: { file: File } | { id: string; access?: DownloadAccess }) => {
      if ("file" in action) {
        const form = new FormData();
        form.append("file", action.file);
        form.append("download_access", access);
        await apiClient.post(base, form, { timeout: 0 });
        setFile(null);
      } else if (action.access) {
        await apiClient.patch(`/academy/materials/${action.id}`, { download_access: action.access });
      } else {
        await apiClient.delete(`/academy/materials/${action.id}`);
      }
    },
    onSuccess: () => client.invalidateQueries({ queryKey: key }),
  });
  return (
    <Stack spacing={2}>
      {materials.error && <Alert severity="error">{errDetail(materials.error)}</Alert>}
      {files.error && <Alert severity="error">{errDetail(files.error)}</Alert>}
      {files.isPending && <Alert severity="info">در حال ذخیره…</Alert>}
      {materials.data?.map((item) => (
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} key={item.id}>
          <Typography sx={{ flex: 1, overflowWrap: "anywhere" }}>{item.filename}</Typography>
          <TextField select size="small" label="اجازه دانلود" value={item.download_access} disabled={files.isPending}
            onChange={(event) => files.mutate({ id: item.id, access: event.target.value as DownloadAccess })}>
            {Object.entries(accessChoices).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
          </TextField>
          <Button color="error" disabled={files.isPending}
            onClick={() => { if (window.confirm(`فایل «${item.filename}» حذف شود؟`)) files.mutate({ id: item.id }); }}>حذف</Button>
        </Stack>
      ))}
      <TextField select size="small" label="اجازه دانلود فایل جدید" value={access}
        onChange={(event) => setAccess(event.target.value as DownloadAccess)}>
        {Object.entries(accessChoices).map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
      </TextField>
      <Button component="label" variant="outlined">
        {file?.name ?? "انتخاب ویدئو، پادکست، PDF یا DOCX"}
        <input hidden type="file" accept=".mp4,.webm,.mp3,.m4a,.ogg,.pdf,.docx" onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          event.target.value = "";
        }} />
      </Button>
      <Button variant="contained" disabled={!file || files.isPending} onClick={() => file && files.mutate({ file })}>بارگذاری فایل</Button>
    </Stack>
  );
}

function QuestionImport({ examId }: { examId: string }) {
  const [file, setFile] = useState<File | null>(null);
  const upload = useMutation({
    mutationFn: async (input: File) => {
      const form = new FormData();
      form.append("file", input);
      const result = await apiClient.post<{ imported: number }>(`/academy/instructor/exams/${examId}/questions/import`, form);
      setFile(null);
      return result.data.imported;
    },
  });
  return (
    <Stack spacing={1}>
      <Typography color="text.secondary">فایل JSON شامل آرایه سؤال‌ها. شماره گزینه صحیح از صفر شروع می‌شود.</Typography>
      <Box component="pre" dir="ltr" sx={{ overflow: "auto", textAlign: "left", fontSize: 13 }}>
        {'[{"prompt":"متن سؤال","options":["گزینه اول","گزینه دوم"],"correct_index":0,"points":1}]'}
      </Box>
      {upload.error && <Alert severity="error">{errDetail(upload.error)}</Alert>}
      {upload.isSuccess && <Alert severity="success">{upload.data} سؤال افزوده شد.</Alert>}
      <Button component="label" variant="outlined">
        {file?.name ?? "انتخاب فایل سؤال‌ها"}
        <input hidden type="file" accept=".json" onChange={(event) => {
          setFile(event.target.files?.[0] ?? null);
          event.target.value = "";
          upload.reset();
        }} />
      </Button>
      <Button variant="contained" disabled={!file || upload.isPending} onClick={() => file && upload.mutate(file)}>افزودن سؤال‌ها</Button>
    </Stack>
  );
}

export default function AcademyInstructorPage() {
  const [courseId, setCourse] = useState("");
  const [sessionId, setSession] = useState("");
  const [examId, setExam] = useState("");
  const courses = useQuery({
    queryKey: ["academy-instructor-courses"],
    queryFn: async () => (await apiClient.get<{ items: TeachingCourse[] }>("/academy/instructor/courses")).data.items,
  });
  const course = courses.data?.find((item) => item.id === courseId);
  return (
    <Paper sx={{ p: 3, maxWidth: 850 }}>
      <Stack spacing={3}>
        <Typography variant="h5">پنل مدرس آکادمی</Typography>
        {courses.error && <Alert severity="error">{errDetail(courses.error)}</Alert>}
        {courses.isPending && <Typography>در حال دریافت دوره‌ها…</Typography>}
        {courses.data?.length === 0 && <Alert severity="info">دوره‌ای به حساب شما اختصاص داده نشده است.</Alert>}
        {!!courses.data?.length && (
          <TextField select label="دوره" value={courseId}
            onChange={(event) => { setCourse(event.target.value); setSession(""); setExam(""); }}>
            {courses.data.map((item) => <MenuItem key={item.id} value={item.id}>{item.title}</MenuItem>)}
          </TextField>
        )}
        {course && (
          <>
            <Divider>فایل‌های جلسه</Divider>
            {course.sessions.length ? (
              <TextField select label="جلسه" value={sessionId} onChange={(event) => setSession(event.target.value)}>
                {course.sessions.map((item) => <MenuItem key={item.id} value={item.id}>{item.title}</MenuItem>)}
              </TextField>
            ) : <Typography>جلسه‌ای برای این دوره ثبت نشده است.</Typography>}
            {sessionId && <MaterialEditor key={sessionId} sessionId={sessionId} />}
            <Divider>بانک سؤال</Divider>
            {course.exams.length ? (
              <TextField select label="آزمون" value={examId} onChange={(event) => setExam(event.target.value)}>
                {course.exams.map((item) => <MenuItem key={item.id} value={item.id}>{item.title}</MenuItem>)}
              </TextField>
            ) : <Typography>آزمونی برای این دوره ثبت نشده است.</Typography>}
            {examId && <Stack spacing={3} key={examId}><ExamWorkbookImport examId={examId} /><QuestionImport examId={examId} /></Stack>}
          </>
        )}
      </Stack>
    </Paper>
  );
}
