// فاز ۱۲۵ — پروفایل رفتاری یک متقاضی: امتیاز تعاملی، نشانه‌های ریسک،
// خط زمانی رخدادها، الگوی ساعتی/هفتگی و رفتار حضور
import { Alert, Box, Chip, Grid, List, ListItem, ListItemIcon, ListItemText,
  Paper, Stack, Typography } from "@mui/material";
import AssessmentRoundedIcon from "@mui/icons-material/AssessmentRounded";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ChatRoundedIcon from "@mui/icons-material/ChatRounded";
import EventBusyRoundedIcon from "@mui/icons-material/EventBusy";
import FolderRoundedIcon from "@mui/icons-material/Folder";
import TaskAltRoundedIcon from "@mui/icons-material/TaskAlt";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "react-router-dom";
import { BarChart, ChartCard, DonutChart } from "../components/charts";
import { fetchApplicantBehavior, type BehaviorProfile } from "../api/analytics";
import { formatJalaliDateTime } from "../utils/jalali";

const faNum = (n: number) => n.toLocaleString("fa-IR");

const SEGMENT_CHIP: Record<string, "success" | "info" | "warning" | "error"> = {
  high: "success", active: "info", low: "warning", risk: "error",
};

const EVENT_ICON: Record<string, React.ReactNode> = {
  case: <FolderRoundedIcon fontSize="small" color="primary" />,
  appointment: <CalendarMonthRoundedIcon fontSize="small" color="secondary" />,
  session: <TaskAltRoundedIcon fontSize="small" sx={{ color: "#2e7d32" }} />,
  psych: <AssessmentRoundedIcon fontSize="small" sx={{ color: "#1E40AF" }} />,
  consultation: <ChatRoundedIcon fontSize="small" sx={{ color: "#00838f" }} />,
};

function Kpi({ title, value, hint, color }: { title: string; value: string; hint?: string; color?: string }) {
  return (
    <Paper variant="outlined" sx={{ p: 1.5, height: "100%" }}>
      <Typography variant="caption" color="text.secondary">{title}</Typography>
      <Typography variant="h6" fontWeight={900} sx={{ color: color ?? "text.primary" }}>{value}</Typography>
      {hint && <Typography variant="caption" color="text.secondary">{hint}</Typography>}
    </Paper>
  );
}

export default function ApplicantBehaviorPage() {
  const { id } = useParams();
  const { data, isLoading, isError } = useQuery<BehaviorProfile>({
    queryKey: ["applicant-behavior", id],
    queryFn: () => fetchApplicantBehavior(id!),
    enabled: !!id,
    refetchInterval: 120_000,
  });

  if (isLoading) {
    return <Typography sx={{ mt: 8, textAlign: "center" }}>در حال بارگذاری پروفایل رفتاری…</Typography>;
  }
  if (isError || !data) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="error">پروفایل رفتاری یافت نشد.</Alert>
      </Box>
    );
  }

  const attendance = [
    { label: "انجام‌شده", value: data.appointments_done, color: "#2e7d32" },
    { label: "در انتظار", value: data.appointments_scheduled, color: "#1565c0" },
    { label: "لغوشده", value: data.appointments_cancelled, color: "#ed8c37" },
    { label: "عدم حضور", value: data.appointments_no_show, color: "#c62828" },
  ];

  return (
    <Box sx={{ p: { xs: 1.5, md: 3 } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <Typography variant="h5" fontWeight={900}>{data.full_name}</Typography>
          <Chip color={SEGMENT_CHIP[data.segment] ?? "default"} label={data.segment_label} />
          <Chip variant="outlined" label={`امتیاز تعاملی: ${faNum(data.engagement_score)}`} />
        </Stack>
        <Chip variant="outlined" label={`آخرین رخداد: ${data.last_activity_at ? formatJalaliDateTime(data.last_activity_at) : "—"}`} />
      </Stack>

      {data.risk_flags.length > 0 && (
        <Alert severity={data.segment === "risk" ? "error" : "warning"} sx={{ mb: 2 }}>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {data.risk_flags.map((f) => <Chip key={f} size="small" label={f} />)}
          </Stack>
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={6} md={2}><Kpi title="پرونده‌ها" value={faNum(data.cases_count)} hint={`فعال: ${faNum(data.cases_active)}`} /></Grid>
        <Grid item xs={6} md={2}><Kpi title="جلسات انجام‌شده" value={faNum(data.sessions_count)} /></Grid>
        <Grid item xs={6} md={2}><Kpi title="ارزیابی‌ها" value={faNum(data.attempts_count)} hint={`دیده‌شده: ${faNum(data.attempts_viewed)}`} /></Grid>
        <Grid item xs={6} md={2}><Kpi title="درخواست مشاوره" value={faNum(data.consults_count)} hint={`پذیرفته‌شده: ${faNum(data.consults_accepted)}`} /></Grid>
        <Grid item xs={6} md={2}><Kpi title="روز بی‌فعالیتی" value={faNum(data.days_idle)} color={data.days_idle > 60 ? "#c62828" : undefined} /></Grid>
        <Grid item xs={6} md={2}><Kpi title="منبع ورود" value="—" hint={data.organization_name ?? "فردی"} /></Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={4}>
          <ChartCard title="رفتار حضور در نوبت‌ها">
            <DonutChart title="نوبت" items={attendance} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={4}>
          <ChartCard title="الگوی روز هفتهٔ رخدادها">
            <BarChart items={data.weekday_pattern} color="#1565c0" height={200} />
          </ChartCard>
        </Grid>
        <Grid item xs={12} md={4}>
          <ChartCard title="الگوی ساعتی رخدادها">
            <BarChart items={data.hour_pattern} color="#ed8c37" height={200} />
          </ChartCard>
        </Grid>
        <Grid item xs={12}>
          <ChartCard title="خط زمانی رفتار (۴۰ رخداد آخر)">
            <List dense>
              {data.timeline.map((e, i) => (
                <ListItem key={i}>
                  <ListItemIcon sx={{ minWidth: 34 }}>{EVENT_ICON[e.type] ?? <EventBusyRoundedIcon fontSize="small" />}</ListItemIcon>
                  <ListItemText
                    primary={e.title}
                    secondary={`${formatJalaliDateTime(e.at)} — ${e.meta ?? ""}`}
                  />
                </ListItem>
              ))}
            </List>
          </ChartCard>
        </Grid>
      </Grid>
    </Box>
  );
}
