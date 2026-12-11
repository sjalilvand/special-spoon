// فاز ۱۲۵ — داشبورد رفتارشناسی متقاضیان: توصیفی + تحلیلی (قیف پذیرش، الگوی زمانی، بخش‌بندی، ریسک)
import { Box, Chip, Grid, Paper, Stack, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, Typography, Button } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { BarChart, ChartCard, DonutChart, TrendChart } from "../components/charts";
import { fetchBehaviorDashboard, type BehaviorDashboard } from "../api/analytics";

const faNum = (n: number) => n.toLocaleString("fa-IR");

const SEGMENT_CHIP: Record<string, "success" | "info" | "warning" | "error"> = {
  high: "success", active: "info", low: "warning", risk: "error",
};

function Kpi({ title, value, hint, color }: { title: string; value: string; hint?: string; color?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, height: "100%" }}>
      <Typography variant="caption" color="text.secondary">{title}</Typography>
      <Typography variant="h5" fontWeight={900} sx={{ color: color ?? "text.primary" }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

const CASE_STATUS_FA: Record<string, string> = {
  new: "جدید", awaiting_assignment: "در انتظار تخصیص", active: "فعال",
  suspended: "معلق", closed: "بسته", archived: "بایگانی",
};

export default function BehaviorAnalyticsPage() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery<BehaviorDashboard>({
    queryKey: ["behavior-dashboard"],
    queryFn: () => fetchBehaviorDashboard(90),
    refetchInterval: 120_000,
  });

  if (isLoading || !data) {
    return <Typography sx={{ mt: 8, textAlign: "center" }}>در حال بارگذاری داشبورد رفتارشناسی…</Typography>;
  }

  const funnelItems = [
    { label: "متقاضی", value: data.funnel.applicants },
    { label: "دارای پرونده", value: data.funnel.with_case },
    { label: "دارای جلسهٔ انجام‌شده", value: data.funnel.with_session },
    { label: "دارای ارزیابی روان‌سنجی", value: data.funnel.with_attempt },
  ];

  return (
    <Box sx={{ p: { xs: 1.5, md: 3 } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={900}>رفتارشناسی متقاضیان</Typography>
          <Typography variant="caption" color="text.secondary">
            تحلیل توصیفی و تحلیلی رفتار پذیرش — بازهٔ {faNum(data.days)} روز اخیر
          </Typography>
        </Box>
        <Chip size="small" label={`به‌روزرسانی: ${new Date(data.generated_at).toLocaleString("fa-IR")}`} />
      </Stack>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={2.4}><Kpi title="کل متقاضیان" value={faNum(data.kpis.applicants_total)} hint={`فعال: ${faNum(data.kpis.applicants_active)}`} /></Grid>
        <Grid item xs={6} md={2.4}><Kpi title="متقاضی جدید در بازه" value={faNum(data.kpis.applicants_new_window)} color="#1565c0" /></Grid>
        <Grid item xs={6} md={2.4}><Kpi title="جلسات انجام‌شده در بازه" value={faNum(data.kpis.sessions_window)} color="#2e7d32" /></Grid>
        <Grid item xs={6} md={2.4}><Kpi title="نرخ غیبت نوبت‌ها" value={`${faNum(data.kpis.no_show_rate)}٪`} color={data.kpis.no_show_rate > 20 ? "#c62828" : undefined} /></Grid>
        <Grid item xs={6} md={2.4}><Kpi title="نرخ لغو نوبت‌ها" value={`${faNum(data.kpis.cancel_rate)}٪`} /></Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={6}>
          <ChartCard title="قیف پذیرش و تبدیل" desc={`تبدیل به پرونده: ${faNum(data.funnel.case_rate)}٪ | تبدیل به جلسه: ${faNum(data.funnel.session_rate)}٪`}>
            <BarChart items={funnelItems} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="بخش‌بندی رفتاری متقاضیان" desc="امتیاز تعاملی: تازگی فعالیت + مشارکت + ارزیابی‌خوانی + حضور">
            <DonutChart title="متقاضی" items={data.segments.map((s) => ({ label: s.label, value: s.value, color: s.color }))} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="روند ثبت متقاضی و جلسات">
            <TrendChart data={data.trends.applicants} color="#BE185D"
              secondary={{ data: data.trends.sessions, color: "#2e7d32", label: "جلسات" }} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="روند ارزیابی‌های روان‌سنجی">
            <TrendChart data={data.trends.attempts} color="#1E40AF" />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="الگوی روز هفتهٔ ثبت متقاضی" desc="چه روزهایی بیشتر متقاضی می‌آیند؟">
            <BarChart items={data.weekday_pattern} color="#1565c0" />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="الگوی ساعتی ثبت متقاضی" desc="ساعات پرتراکم ثبت (۰ تا ۲۳)">
            <BarChart items={data.hour_pattern} height={230} color="#ed8c37" />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="منبع ارجاع متقاضیان" desc="بیشترین منابع ورود (۸ مورد اول)">
            <BarChart items={data.referral_sources} color="#00838f" />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={6}>
          <ChartCard title="توزیع وضعیت پرونده‌ها">
            <DonutChart title="پرونده" items={Object.entries(data.cases_by_status).map(([k, v]) => ({
              label: CASE_STATUS_FA[k] ?? k, value: v,
              color: k === "active" ? "#2e7d32" : k === "closed" ? "#9e9e9e" : k === "awaiting_assignment" ? "#ed8c37" : "#1565c0",
            }))} />
          </ChartCard>
        </Grid>
        <Grid item xs={12}>
          <ChartCard title="متقاضیان پرریسک (اولویت تماس)" desc="کمترین امتیاز تعاملی — نشانه‌های ریزش">
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>متقاضی</TableCell>
                    <TableCell>بخش رفتاری</TableCell>
                    <TableCell>امتیاز</TableCell>
                    <TableCell>روز بی‌فعالیتی</TableCell>
                    <TableCell>نشانه‌های ریسک</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.top_risk.length === 0 && (
                    <TableRow><TableCell colSpan={6}>متقاضی پرریسکی نیست.</TableCell></TableRow>
                  )}
                  {data.top_risk.map((r) => (
                    <TableRow key={r.id} hover>
                      <TableCell>{r.full_name}</TableCell>
                      <TableCell><Chip size="small" color={SEGMENT_CHIP[data.segments.find((s) => s.label === r.segment_label)?.segment ?? "risk"]} label={r.segment_label} /></TableCell>
                      <TableCell>{faNum(r.engagement_score)}</TableCell>
                      <TableCell>{faNum(r.days_idle)}</TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                          {r.risk_flags.map((f) => <Chip key={f} size="small" variant="outlined" label={f} />)}
                        </Stack>
                      </TableCell>
                      <TableCell align="left">
                        <Button size="small" onClick={() => navigate(`/behavior-applicants/${r.id}`)}>پروفایل رفتاری</Button>
                      </TableCell>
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
