/**
 * فاز ۱۲۶ — کارت داشبورد چت بر پایهٔ نقش.
 * هر کاربر فقط آمار دایرهٔ خودش را می‌بیند:
 * - همه: آمار شخصی (گفتگوها، پیام‌ها، نخوانده‌ها)؛
 * - مدیر سازمان: + آمار تجمیعی سازمانش؛
 * - مدیر سامانه: + آمار کل سامانه.
 * هیچ محتوای پیامی نمایش داده نمی‌شود — فقط شمارش.
 */
import { Box, Card, CardContent, Chip, Stack, Typography } from "@mui/material";
import { useQuery } from "@tanstack/react-query";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import ForumRoundedIcon from "@mui/icons-material/ForumRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import MarkChatUnreadRoundedIcon from "@mui/icons-material/MarkChatUnreadRounded";
import GroupsRoundedIcon from "@mui/icons-material/GroupsRounded";
import WifiRoundedIcon from "@mui/icons-material/WifiRounded";
import { fetchChatSummary } from "../api/chat";
import { useI18n } from "../i18n";

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number | string }) {
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{
      px: 1.5, py: 1, borderRadius: "14px",
      bgcolor: "rgba(223, 102, 116, 0.07)", border: "1px solid rgba(223, 102, 116, 0.16)",
    }}>
      {icon}
      <Box>
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.1 }}>{label}</Typography>
        <Typography variant="subtitle1" fontWeight={900}>{typeof value === "number" ? value.toLocaleString("fa-IR") : value}</Typography>
      </Box>
    </Stack>
  );
}

export default function ChatSummaryCard() {
  const { t } = useI18n();
  const q = useQuery({
    queryKey: ["chat-summary"],
    queryFn: fetchChatSummary,
    refetchInterval: 45_000,
    retry: 1,
  });
  if (q.isError || !q.data) return null;
  const d = q.data;

  return (
    <Card sx={{ borderRadius: "18px", mb: 1.5, bgcolor: "rgba(255,255,255,.92)", border: "1px solid rgba(223,102,116,.18)" }}>
      <CardContent sx={{ py: 1.5, px: 2, "&:last-child": { pb: 1.5 } }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap sx={{ rowGap: 1 }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <DashboardRoundedIcon fontSize="small" sx={{ color: "#B83B52" }} />
            <Typography variant="subtitle2" fontWeight={900}>{t("chat.dashboard")}</Typography>
            <Chip size="small" color={d.system ? "secondary" : d.org ? "primary" : "default"}
              label={d.system ? t("chat.scope.system") : d.org ? t("chat.scope.org") : t("chat.scope.personal")} />
          </Stack>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ rowGap: 1 }}>
            <Stat icon={<ForumRoundedIcon fontSize="small" />} label={t("chat.myConversations")} value={d.me.conversations} />
            <Stat icon={<SendRoundedIcon fontSize="small" />} label={t("chat.myMessages")} value={d.me.messages_sent} />
            <Stat icon={<MarkChatUnreadRoundedIcon fontSize="small" />} label={t("chat.myUnread")} value={d.me.unread_total} />
            {d.org && (
              <>
                <Stat icon={<GroupsRoundedIcon fontSize="small" />} label={t("chat.orgMembers")} value={d.org.members_active} />
                <Stat icon={<WifiRoundedIcon fontSize="small" />} label={t("chat.orgOnline")} value={d.org.members_online} />
                <Stat icon={<SendRoundedIcon fontSize="small" />} label={t("chat.orgMessages24h")} value={d.org.messages_24h} />
              </>
            )}
            {d.system && (
              <>
                <Stat icon={<GroupsRoundedIcon fontSize="small" />} label={t("chat.systemUsers")} value={d.system.users_active} />
                <Stat icon={<WifiRoundedIcon fontSize="small" />} label={t("chat.systemOnline")} value={d.system.online_now} />
                <Stat icon={<SendRoundedIcon fontSize="small" />} label={t("chat.systemMessages24h")} value={d.system.messages_24h} />
              </>
            )}
          </Stack>
        </Stack>
      </CardContent>
    </Card>
  );
}
