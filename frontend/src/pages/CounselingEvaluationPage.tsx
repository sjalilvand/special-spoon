// فاز ۱۲۵ — ارزیابی مشاوره‌ها: عملکرد هر مشاور (جلسات، حضور، نگه‌داشت، رضایت سنجیده‌شده)
import { Box, Chip, Grid, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { BarChart, ChartCard, DonutChart } from "../components/charts";
import { fetchCounselingEvaluation, type CounselingEvaluation, type CounselorEvalRow } from "../api/analytics";

const faNum = (n: number) => n.toLocaleString("fa-IR");

function Kpi({ title, value, hint, color }: { title: string; value: string; hint?: string; color?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
      <Typography variant="caption" color="text.secondary">{title}</Typography>
      <Typography variant="h5" fontWeight={900} sx={{ color: color ?? "text.primary" }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

function ratingChip(v: number | null): React.ReactNode {
  if (v == null) return <Chip size="small" variant="outlined" label="بدون نظر" />;
  return <Chip size="small" color={v >= 4 ? "success" : v >= 3 ? "warning" : "error"} label={`${faNum(v)} از ۵`} />;
}

export default function CounselingEvaluationPage() {
  const { data, isLoading } = useQuery<CounselingEvaluation>({
    queryKey: ["counseling-evaluation"],
    queryFn: () => fetchCounselingEvaluation(90),
    refetchInterval: 120_000,
  });

  if (isLoading || !data) {
    return <Typography sx={{ mt: 8, textAlign: "center" }}>در حال بارگذاری ارزیابی مشاوره‌ها…</Typography>;
  }

  const breakdown = [5, 4, 3, 2, 1].map((r) => ({
    label: `${faNum(r)} ستاره`,
    value: data.overall.rating_breakdown[String(r)] ?? 0,
    color: r >= 4 ? "#2e7d32" : r === 3 ? "#ed8c37" : "#c62828",
  }));

  return (
    <Box sx={{ p: { xs: 1.5, md: 3 } }}>
      <Stack sx={{ mb: 2 }}>
        <Typography variant="h5" fontWeight={900}>ارزیابی مشاوره‌ها</Typography>
        <Typography variant="caption" color="text.secondary">
          عملکرد مشاوران در {faNum(data.days)} روز اخیر + رضایت سنجیده‌شده از نظرات ثبت‌شده
        </Typography>
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={3}><Kpi title="جلسات انجام‌شده در بازه" value={faNum(data.overall.sessions_total)} color="#2e7d32" /></Grid>
        <Grid item xs={6} md={3}><Kpi title="میانگین رضایت" value={data.overall.avg_rating ? `${faNum(data.overall.avg_rating)} از ۵` : "—"} hint={`${faNum(data.overall.review_count)} نظر`} /></Grid>
        <Grid item xs={6} md={3}><Kpi title="نرخ غیبت کل" value={`${faNum(data.overall.no_show_rate)}٪`} color={data.overall.no_show_rate > 20 ? "#c62828" : undefined} /></Grid>
        <Grid item xs={6} md={3}><Kpi title="نوبت‌های ثبت‌شده در بازه" value={faNum(data.overall.appointments_total)} /></Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <ChartCard title="توزیع امتیازها (نظرات منتشرشده)">
            <DonutChart title="نظر" items={breakdown} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={8}>
          <ChartCard title="جلسات هر مشاور در بازه">
            <BarChart items={data.items.filter((x) => x.sessions_count > 0).slice(0, 10)
              .map((x) => ({ label: x.counselor_name, value: x.sessions_count }))} color="#2e7d32" />
          </ChartCard>
        </Grid>
        <Grid item xs={12}>
          <ChartCard title="کارنامهٔ مشاوران" desc="مرتب بر اساس جلسات انجام‌شده">
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>مشاور</TableCell>
                    <TableCell>جلسات</TableCell>
                    <TableCell>مراجعان</TableCell>
                    <TableCell>نگه‌داشت (≥۲ جلسه)</TableCell>
                    <TableCell>نوبت‌ها</TableCell>
                    <TableCell>غیبت</TableCell>
                    <TableCell>لغو</TableCell>
                    <TableCell>میانگین مدت</TableCell>
                    <TableCell>رضایت</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.items.map((r: CounselorEvalRow) => (
                    <TableRow key={r.counselor_id} hover>
                      <TableCell>{r.counselor_name}</TableCell>
                      <TableCell>{faNum(r.sessions_count)}</TableCell>
                      <TableCell>{faNum(r.clients_count)}</TableCell>
                      <TableCell>{r.clients_count > 0 ? `${faNum(r.retention_rate)}٪ (${faNum(r.retained_clients)})` : "—"}</TableCell>
                      <TableCell>{faNum(r.appointments_total)}</TableCell>
                      <TableCell>{faNum(r.no_show)} ({faNum(r.no_show_rate)}٪)</TableCell>
                      <TableCell>{faNum(r.cancelled)} ({faNum(r.cancel_rate)}٪)</TableCell>
                      <TableCell>{r.avg_session_duration ? `${faNum(r.avg_session_duration)} دقیقه` : "—"}</TableCell>
                      <TableCell>{ratingChip(r.avg_rating)}{r.review_count > 0 && <Typography variant="caption" color="text.secondary" sx={{ mr: 1 }}>({faNum(r.review_count)})</Typography>}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </ChartCard>
        </Grid>
      </Grid>
    </Box>
  );
}
