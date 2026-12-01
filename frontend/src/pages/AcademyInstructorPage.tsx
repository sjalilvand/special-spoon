import SessionMaterialsManager from "../components/SessionMaterialsManager";
import ExamWorkbookImport from "../components/ExamWorkbookImport";
import { useState } from "react";
import { Alert, Box, Button, Divider, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery } from "@tanstack/react-query";
import { apiClient, errDetail } from "../api/client";

type Item = { id: string; title: string };
type TeachingCourse = Item & { sessions: Item[]; exams: Item[] };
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
            {sessionId && <SessionMaterialsManager key={sessionId} sessionId={sessionId} />}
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
