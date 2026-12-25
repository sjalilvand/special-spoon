import { ReactNode, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert, AppBar, Avatar, Box, Button, Chip, Collapse, Container, Dialog, DialogActions,
  DialogContent, DialogTitle, Divider, Drawer, IconButton, List, ListItemButton,
  ListItemIcon, ListItemText, Menu, MenuItem, Stack, TextField, Toolbar, Tooltip,
  Typography, useMediaQuery, useTheme,
} from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ConfirmationNumberRoundedIcon from "@mui/icons-material/ConfirmationNumberRounded";
import EventNoteRoundedIcon from "@mui/icons-material/EventNoteRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import SmsOutlined from "@mui/icons-material/SmsOutlined";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import FolderSharedRoundedIcon from "@mui/icons-material/FolderSharedRounded";
import FiberManualRecordRoundedIcon from "@mui/icons-material/FiberManualRecordRounded";
import PeopleAltRoundedIcon from "@mui/icons-material/PeopleAltRounded";
import SchoolRoundedIcon from "@mui/icons-material/SchoolRounded";
import AccountBalanceWalletRoundedIcon from "@mui/icons-material/AccountBalanceWalletRounded";
import CorporateFareRoundedIcon from "@mui/icons-material/CorporateFareRounded";
import AssignmentTurnedInRoundedIcon from "@mui/icons-material/AssignmentTurnedInRounded";
import SettingsSuggestRoundedIcon from "@mui/icons-material/SettingsSuggestRounded";
import EditNoteIcon from "@mui/icons-material/EditNote";
import DesignServicesRoundedIcon from "@mui/icons-material/DesignServicesRounded";
import NotificationsNoneRoundedIcon from "@mui/icons-material/NotificationsNoneRounded";
import LockResetRoundedIcon from "@mui/icons-material/LockResetRounded";
import LogoutRoundedIcon from "@mui/icons-material/LogoutRounded";
import PublicRoundedIcon from "@mui/icons-material/PublicRounded";
import PersonPanelRoundedIcon from "@mui/icons-material/PersonRounded";
import AccountCircleRoundedIcon from "@mui/icons-material/AccountCircleRounded";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import {
  Assignment, Badge, ChatBubbleRounded, Dashboard as DashboardIcon, Description, Diversity3,
  DynamicForm, EventNote, FactCheck, Folder, Forum, Gavel, Grade, GroupAdd, HealthAndSafety,
  HelpOutline, HistoryEdu, Inbox, Insights, Map, MenuBook, Paid, PersonSearch, Psychology,
  QueryStats, Receipt, RequestQuote, Rule, ShieldRounded, SupportAgent, TrackChanges,
  UploadFile, Warning, Wallet, Web, VerifiedUser,
} from "@mui/icons-material";
import { useAuth } from "../auth/AuthContext";
import { errDetail } from "../api/client";
import { fetchMyChatProfile, updateMyProfile } from "../api/chat";
import NotificationBell from "./NotificationBell";
import AccessibilityPanel from "./AccessibilityPanel";
import { LANGS, useI18n } from "../i18n";
import { useA11y } from "../accessibility";
import LanguageRoundedIcon from "@mui/icons-material/LanguageRounded";
import AccessibilityNewRoundedIcon from "@mui/icons-material/AccessibilityNewRounded";

const VerifiedUserIconSafe = VerifiedUser;
const BrandIcon = Psychology;

type Roles = string[];
interface NavItem { label: string; code?: string; path: string; roles: Roles; menuKey?: string; icon: ReactNode; danger?: boolean; }
interface NavGroup { label: string; icon: ReactNode; items: NavItem[]; }

const ALL_STAFF: Roles = ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR", "SYSTEM_ADMIN"];

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "میز کار", icon: <DashboardRoundedIcon />,
    items: [
      { label: "داشبورد عملیاتی", path: "/dashboard", roles: ALL_STAFF, menuKey: "dashboard", icon: <DashboardIcon /> },
      { label: "کارتابل من", path: "/cartable", roles: ALL_STAFF, menuKey: "cartable", icon: <Inbox /> },
      { label: "داشبورد مدیر", code: "B24", path: "/admin-dashboard", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "admin-dashboard", icon: <QueryStats /> },
      // فاز ۱۲۵ — تحلیل و رفتارشناسی متقاضیان + ارزیابی مشاوره‌ها
      { label: "رفتارشناسی متقاضیان", path: "/behavior-analytics", roles: ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "SYSTEM_ADMIN"], menuKey: "behavior-analytics", icon: <PersonSearch /> },
      { label: "ارزیابی مشاوره‌ها", path: "/counseling-evaluation", roles: ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "SYSTEM_ADMIN"], menuKey: "counseling-evaluation", icon: <Grade /> },
      { label: "گزارش‌ساز و داشبورد", path: "/report-builder", roles: ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "SYSTEM_ADMIN", "DPO"], menuKey: "report-builder", icon: <Insights /> },
      { label: "گزارش انطباق DPO", path: "/dpo-report", roles: ["ORG_MANAGER", "SYSTEM_ADMIN", "DPO"], menuKey: "dpo-report", icon: <Gavel /> },
      { label: "گفتگوی آنلاین", path: "/chat", roles: ["*"], menuKey: "chat", icon: <ChatBubbleRounded /> },
      { label: "فرم‌های من (نظرسنجی‌ها)", path: "/my-forms", roles: ["*"], menuKey: "my-forms", icon: <Assignment /> },
    ],
  },
  {
    label: "پرونده و درمان", icon: <FolderSharedRoundedIcon />,
    items: [
      { label: "پرونده‌ها", path: "/cases", roles: ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "cases", icon: <Folder /> },
      { label: "درخواست‌های مشاوره", path: "/consultation-requests", roles: ["ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN", "COUNSELOR"], menuKey: "consultation-requests", icon: <Inbox /> },
      { label: "کارتابل مشاور", path: "/worklist", roles: ["COUNSELOR"], menuKey: "worklist", icon: <EventNote /> },
      { label: "ارزیابی‌های من", path: "/my-assessments", roles: ["COUNSELOR"], menuKey: "my-assessments", icon: <HistoryEdu /> },
      { label: "بررسی‌های فنی", path: "/reviews", roles: ["TECHNICAL_SUPERVISOR"], menuKey: "reviews", icon: <Rule /> },
      { label: "هشدارهای سطح ۳", path: "/level3-alerts", roles: ["TECHNICAL_SUPERVISOR"], menuKey: "level3-alerts", icon: <Warning />, danger: true },
      { label: "پرونده‌های تحت نظارت", path: "/supervised-cases", roles: ["TECHNICAL_SUPERVISOR"], menuKey: "supervised-cases", icon: <HealthAndSafety /> },
    ],
  },
  {
    label: "پذیرش و مشتریان", icon: <PeopleAltRoundedIcon />,
    items: [
      { label: "متقاضیان", path: "/applicants", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "applicants", icon: <PersonSearch /> },
      { label: "فراخوان همکاری", path: "/farakhan", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "farakhan", icon: <PersonAddAltRoundedIcon /> },
      { label: "گفتگوهای عمومی سایت", path: "/public-chats", roles: ["ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN"], menuKey: "public-chats", icon: <Forum /> },
      { label: "ورود اکسل", path: "/imports", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "imports", icon: <UploadFile /> },
    ],
  },
  {
    label: "محتوا و آموزش", icon: <SchoolRoundedIcon />,
    items: [
      { label: "دسته‌بندی موضوعی", code: "B32", path: "/topics", roles: ALL_STAFF, menuKey: "topics", icon: <Badge /> },
      { label: "محتوا و دوره‌ها", code: "B33–B36", path: "/learning", roles: ALL_STAFF, menuKey: "learning", icon: <MenuBook /> },
      { label: "مرکز آزمون روان‌شناسی", code: "B37", path: "/psych-tests", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION", "APPLICANT"], menuKey: "psych-tests", icon: <Psychology /> },
      { label: "آزمون‌های برگزارشده", path: "/psych-attempts", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION"], menuKey: "psych-attempts", icon: <ChecklistRoundedIcon /> },
      { label: "پرونده‌های مشاوره", path: "/counseling-files", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION"], menuKey: "counseling-files", icon: <FolderSharedRoundedIcon /> },
      // فاز ۱۳۷ — ضبط جلسات و متن مکالمه (دسترسی بالینی)
      { label: "جلسات و ضبط‌ها", path: "/recordings", roles: ["SYSTEM_ADMIN", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "recordings", icon: <FiberManualRecordRoundedIcon /> },
    ],
  },
  {
    label: "مالی", icon: <AccountBalanceWalletRoundedIcon />,
    items: [
      { label: "سفارش و پرداخت", code: "B10", path: "/orders", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "orders", icon: <Paid /> },
      { label: "کیف پول", code: "B18", path: "/wallet", roles: ["*"], menuKey: "wallet", icon: <Wallet /> },
      { label: "حسابداری", code: "B22", path: "/accounting", roles: ["SYSTEM_ADMIN", "ORG_MANAGER"], menuKey: "accounting", icon: <Receipt /> },
      { label: "خدمات و تعرفه‌ها", path: "/services", roles: ALL_STAFF, menuKey: "services", icon: <RequestQuote /> },
    ],
  },
  {
    label: "سازمان و منابع", icon: <CorporateFareRoundedIcon />,
    items: [
      { label: "سازمان‌ها", code: "B21", path: "/organizations", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "organizations", icon: <CorporateFareRoundedIcon /> },
      { label: "پذیرش سازمانی", path: "/org-intake", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "ORG_OFFICER", "TECHNICAL_SUPERVISOR", "FINANCE_OFFICER"], menuKey: "org-intake", icon: <Badge /> },
      { label: "معرفی‌نامه‌های سازمانی", path: "/org-referrals", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "org-referrals", icon: <ConfirmationNumberRoundedIcon /> },
      { label: "آزمون‌های سازمانی", path: "/org-programs", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR", "APPLICANT"], menuKey: "org-programs", icon: <AssignmentTurnedInRoundedIcon /> },
      { label: "آزمون‌های برگزارشده سازمانی", path: "/org-exam-results", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "org-exam-results", icon: <ChecklistRoundedIcon /> },
      { label: "نوبت‌ها", path: "/appointments", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR", "BRANCH_MANAGER"], menuKey: "appointments", icon: <EventNoteRoundedIcon /> },
      { label: "مشاوران", path: "/counselors", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR"], menuKey: "counselors", icon: <Diversity3 /> },
      { label: "بازبینی صلاحیت", path: "/verification-reviews", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR"], menuKey: "verification-reviews", icon: <VerifiedUserIconSafe /> },
      { label: "شعب", code: "B31", path: "/branches", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "branches", icon: <Map /> },
    ],
  },
  {
    label: "سامانه و پشتیبانی", icon: <SettingsSuggestRoundedIcon />,
    items: [
      { label: "فرایندها (BPMN)", path: "/processes", roles: ALL_STAFF, menuKey: "processes", icon: <Insights /> },
      { label: "مانیتورینگ فرایندها", code: "B42", path: "/process-monitoring", roles: ALL_STAFF, menuKey: "process-monitoring", icon: <TrackChanges /> },
      { label: "فرم‌ساز و نظرسنجی", path: "/form-builder", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "form-builder", icon: <DynamicForm /> },
      { label: "پاسخ‌های فرم‌ها", path: "/form-responses", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "form-responses", icon: <FactCheck /> },
      { label: "فرم‌ساز آزمون‌ها", path: "/psych-tests/builder", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "psych-form-builder", icon: <EditNoteIcon /> },
      { label: "ویرایشگر صفحات عمومی", path: "/site-content", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "site-content-editor", icon: <DesignServicesRoundedIcon /> },
      { label: "پشتیبانی", code: "B23", path: "/support", roles: [...ALL_STAFF, "APPLICANT"], menuKey: "support", icon: <SupportAgent /> },
      { label: "دستیار هوشمند", path: "/assistant", roles: [...ALL_STAFF, "APPLICANT"], menuKey: "assistant", icon: <Forum /> },
      { label: "یکپارچه‌سازی‌ها", code: "B28", path: "/integrations", roles: ["SYSTEM_ADMIN", "ORG_MANAGER"], menuKey: "integrations", icon: <Web /> },
      // فاز ۱۳۸ — بخش ۹ سند: صندوق پیام مدیر (وضعیت ارسال + تلاش مجدد)
      { label: "صندوق پیام", path: "/outbox", roles: ["SYSTEM_ADMIN", "ORG_MANAGER"], menuKey: "admin-outbox", icon: <SmsOutlined /> },
      { label: "کاربران", path: "/users", roles: ["SYSTEM_ADMIN"], menuKey: "users", icon: <GroupAdd /> },
      { label: "نقش‌ها و دسترسی‌ها", path: "/roles-permissions", roles: ["SYSTEM_ADMIN"], menuKey: "roles-permissions", icon: <ShieldRounded /> },
      { label: "رخدادهای امنیتی", path: "/audit-events", roles: ["SYSTEM_ADMIN"], menuKey: "audit-events", icon: <Description /> },
      { label: "راهنمای سامانه", path: `${import.meta.env.BASE_URL}user-guide.html`, roles: ["*"], menuKey: "system-guide", icon: <HelpOutline /> },
      { label: "گزارش پیشرفت پروژه", path: `${import.meta.env.BASE_URL}project-status.html`, roles: ["*"], menuKey: "project-progress", icon: <MenuBook /> },
    ],
  },
];

// فاز ۱۲۶ — ترجمهٔ عنوان گروه‌های منو بر پایهٔ برچسب فارسیِ مبدأ
const GROUP_TITLE_KEYS: Record<string, string> = {
  "میز کار": "group.workdesk",
  "پرونده و درمان": "group.cases-group",
  "پذیرش و مشتریان": "group.intake",
  "محتوا و آموزش": "group.content",
  "مالی": "group.finance",
  "سازمان و منابع": "group.org",
  "سامانه و پشتیبانی": "group.system",
};

function useNavVisibility(has: (rs: Roles) => boolean, menuPerms: Record<string, string> | null,
                          t: (key: string) => string, tMenu: (label: string, menuKey?: string) => string) {
  return NAV_GROUPS.map((g) => ({
    ...g,
    label: t(GROUP_TITLE_KEYS[g.label] ?? g.label),
    items: g.items
      .filter((it) => menuPerms ? (it.menuKey ? menuPerms[it.menuKey] !== undefined : true) : (it.roles.includes("*") || has(it.roles)))
      .map((it) => ({ ...it, label: tMenu(it.label, it.menuKey) })),
  })).filter((g) => g.items.length > 0);
}

const DRAWER_OPEN_WIDTH = 282;
const DRAWER_MINI_WIDTH = 72;

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout, impersonation, exitImpersonation } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));

  const roles = user?.roles ?? [];
  const has = (rs: Roles) => rs.some((r) => roles.includes(r));
  const menuPerms = user?.menu_permissions ?? null;
  const { t, tMenu, lang, setLang } = useI18n();
  const { openPanel: openA11yPanel } = useA11y();
  const visibleGroups = useNavVisibility(has, menuPerms, t, tMenu);
  const isApplicant = has(["APPLICANT"]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);
  const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null);
  const [profileDialogOpen, setProfileDialogOpen] = useState(false);
  const [langAnchor, setLangAnchor] = useState<null | HTMLElement>(null);

  useEffect(() => {
    const activeGrp = visibleGroups.find((g) =>
      g.items.some((it) => location.pathname === it.path || location.pathname.startsWith(it.path + "/")),
    );
    if (activeGrp) setExpandedGroup(activeGrp.label);
  }, [location.pathname]);

  const accountQ = useQuery({ queryKey: ["my-account"], queryFn: fetchMyChatProfile, enabled: Boolean(user) });
  const [pfName, setPfName] = useState("");
  const [pfBio, setPfBio] = useState("");
  const [pfEmail, setPfEmail] = useState("");
  const [pfSaved, setPfSaved] = useState(false);
  const [pfError, setPfError] = useState<string | null>(null);

  useEffect(() => {
    if (accountQ.data) {
      setPfName(accountQ.data.display_name ?? "");
      setPfBio(accountQ.data.bio ?? "");
      setPfEmail(accountQ.data.email ?? "");
    } else if (user) {
      setPfName(user.display_name ?? "");
    }
  }, [accountQ.data, user]);

  const saveProfile = useMutation({
    mutationFn: () => updateMyProfile({ display_name: pfName.trim(), bio: pfBio, email: pfEmail.trim() }),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ["my-account"] }); setPfSaved(true); },
    onError: (e) => setPfError(errDetail(e)),
  });

  const go = (path: string) => {
    if (isMobile) setMobileOpen(false);
    if (path.endsWith(".html")) { window.open(path, "_blank", "noopener"); return; }
    navigate(path);
  };

  const doLogout = async () => {
    setUserMenuAnchor(null);
    setMobileOpen(false);
    if (impersonation) { exitImpersonation(); return; }
    await logout();
    navigate("/login");
  };

  const groupActive = (g: NavGroup) => g.items.some((it) => location.pathname === it.path || location.pathname.startsWith(it.path + "/"));
  const drawerWidth = isMobile ? DRAWER_OPEN_WIDTH : (sidebarCollapsed ? DRAWER_MINI_WIDTH : DRAWER_OPEN_WIDTH);
  const displayName = accountQ.data?.display_name || user?.display_name || "کاربر سامانه";

  const sidebarContent = (
    <Box sx={{ height: "100%", display: "flex", flexDirection: "column", background: "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(255,246,248,0.99) 100%)", borderLeft: "1.5px solid rgba(223, 102, 116, 0.2)", boxShadow: "-6px 0 28px rgba(184, 59, 82, 0.08)" }}>
      <Stack direction="row" alignItems="center" justifyContent={sidebarCollapsed && !isMobile ? "center" : "space-between"} sx={{ px: sidebarCollapsed && !isMobile ? 1 : 2, py: 1.5, minHeight: 64, borderBottom: "1px solid rgba(223, 102, 116, 0.16)", background: "linear-gradient(135deg, rgba(223, 102, 116, 0.12) 0%, rgba(246, 195, 172, 0.18) 100%)" }}>
        {(!sidebarCollapsed || isMobile) && (
          <Stack direction="row" spacing={1} alignItems="center" sx={{ cursor: "pointer" }} onClick={() => go("/")}>
            <Box sx={{ width: 36, height: 36, borderRadius: "12px", display: "flex", alignItems: "center", justifyContent: "center", background: "linear-gradient(135deg, #B83B52 0%, #DF6674 100%)", color: "#fff", boxShadow: "0 6px 14px rgba(223, 102, 116, 0.35)" }}>
              <BrandIcon fontSize="small" />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={900} sx={{ color: "#251F2D", lineHeight: 1.1 }}>مرکز مشاوره رز</Typography>
              <Typography variant="caption" sx={{ color: "#8E1F3A", fontWeight: 700, fontSize: 10.5 }}>منوی دسته‌بندی‌شده</Typography>
            </Box>
          </Stack>
        )}
        <Tooltip title={isMobile ? "بستن منو" : (sidebarCollapsed ? "باز کردن منوی کناری" : "جمع کردن منوی کناری")}>
          <IconButton size="small" onClick={() => (isMobile ? setMobileOpen(false) : setSidebarCollapsed((v) => !v))} sx={{ bgcolor: "#FFFFFF", border: "1px solid rgba(223, 102, 116, 0.28)", color: "#B83B52", boxShadow: "0 4px 10px rgba(223, 102, 116, 0.14)", "&:hover": { bgcolor: "#FDECEF" } }}>
            {isMobile ? <ChevronRightRoundedIcon /> : sidebarCollapsed ? <ChevronLeftRoundedIcon /> : <ChevronRightRoundedIcon />}
          </IconButton>
        </Tooltip>
      </Stack>

      <List component="nav" sx={{ flexGrow: 1, overflowY: "auto", px: 1, py: 1.5 }}>
        {isApplicant && (
          <Tooltip title={sidebarCollapsed && !isMobile ? "پنل من" : ""} placement="left">
            <ListItemButton onClick={() => go("/me")} selected={location.pathname === "/me"} sx={{ mb: 1, borderRadius: "14px", justifyContent: sidebarCollapsed && !isMobile ? "center" : "flex-start", px: sidebarCollapsed && !isMobile ? 1 : 1.75, py: 1.1, bgcolor: location.pathname === "/me" ? "rgba(223, 102, 116, 0.14)" : "rgba(255,255,255,0.75)", border: "1px solid rgba(223, 102, 116, 0.2)", "&.Mui-selected": { background: "linear-gradient(135deg, #B83B52 0%, #DF6674 100%)", color: "#fff", "& .MuiListItemIcon-root": { color: "#fff" } } }}>
              <ListItemIcon sx={{ minWidth: sidebarCollapsed && !isMobile ? 0 : 36, color: "#B83B52" }}><PersonPanelRoundedIcon /></ListItemIcon>
              {(!sidebarCollapsed || isMobile) && <ListItemText primary="پنل من" primaryTypographyProps={{ fontWeight: 800, fontSize: 13.5 }} />}
            </ListItemButton>
          </Tooltip>
        )}

        {visibleGroups.map((g) => {
          const expanded = expandedGroup === g.label && (!sidebarCollapsed || isMobile);
          const active = groupActive(g);
          return (
            <Box key={g.label} sx={{ mb: 0.75 }}>
              <Tooltip title={sidebarCollapsed && !isMobile ? g.label : ""} placement="left">
                <ListItemButton
                  onClick={() => {
                    if (sidebarCollapsed && !isMobile) { setSidebarCollapsed(false); setExpandedGroup(g.label); }
                    else { setExpandedGroup(expanded ? null : g.label); }
                  }}
                  sx={{ borderRadius: "14px", justifyContent: sidebarCollapsed && !isMobile ? "center" : "flex-start", px: sidebarCollapsed && !isMobile ? 1 : 1.6, py: 1.05, background: expanded ? "linear-gradient(135deg, rgba(223,102,116,0.16) 0%, rgba(246,195,172,0.24) 100%)" : active ? "rgba(223, 102, 116, 0.09)" : "transparent", border: expanded ? "1px solid rgba(223,102,116,0.28)" : "1px solid transparent", transition: "all 0.2s ease", "&:hover": { bgcolor: "rgba(223, 102, 116, 0.1)" } }}
                >
                  <ListItemIcon sx={{ minWidth: sidebarCollapsed && !isMobile ? 0 : 36, color: active || expanded ? "#B83B52" : "#6B5E68" }}>{g.icon}</ListItemIcon>
                  {(!sidebarCollapsed || isMobile) && (
                    <>
                      <ListItemText primary={g.label} primaryTypographyProps={{ fontWeight: 800, fontSize: 13.5, color: active || expanded ? "#8E1F3A" : "#251F2D" }} />
                      {expanded ? <ExpandLessRoundedIcon fontSize="small" sx={{ color: "#B83B52" }} /> : <ExpandMoreRoundedIcon fontSize="small" sx={{ color: "#8C7D87" }} />}
                    </>
                  )}
                </ListItemButton>
              </Tooltip>

              {(!sidebarCollapsed || isMobile) && (
                <Collapse in={expanded} timeout="auto" unmountOnExit>
                  <List disablePadding sx={{ mt: 0.5, mr: 1.5, pr: 1, borderRight: "2px solid rgba(223, 102, 116, 0.28)" }}>
                    {g.items.map((it) => {
                      const itemSelected = location.pathname === it.path;
                      return (
                        <ListItemButton key={it.path} onClick={() => go(it.path)} selected={itemSelected} sx={{ borderRadius: "12px", py: 0.75, px: 1.25, mb: 0.35, "&.Mui-selected": { background: "linear-gradient(135deg, #B83B52 0%, #DF6674 100%)", color: "#FFFFFF", boxShadow: "0 6px 14px -4px rgba(223, 102, 116, 0.48)", "& .MuiListItemIcon-root": { color: "#FFFFFF" } }, "&:hover": { bgcolor: itemSelected ? undefined : "rgba(223, 102, 116, 0.08)" } }}>
                          <ListItemIcon sx={{ minWidth: 30, color: it.danger ? "error.main" : "#DF6674", "& svg": { fontSize: 18 } }}>{it.icon}</ListItemIcon>
                          <ListItemText primary={<Stack direction="row" spacing={0.6} alignItems="center"><Typography variant="body2" fontWeight={itemSelected ? 800 : 600} sx={{ fontSize: 12.6 }}>{it.label}</Typography>{it.code && <Chip size="small" variant="outlined" sx={{ height: 16, fontSize: 9.5, borderColor: itemSelected ? "rgba(255,255,255,0.6)" : undefined, color: itemSelected ? "#fff" : undefined }} label={it.code} />}</Stack>} />
                        </ListItemButton>
                      );
                    })}
                  </List>
                </Collapse>
              )}
            </Box>
          );
        })}
      </List>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh", bgcolor: "#fffafb" }}>
      {isMobile ? (
        <Drawer anchor="right" open={mobileOpen} onClose={() => setMobileOpen(false)} PaperProps={{ sx: { width: DRAWER_OPEN_WIDTH } }}>
          {sidebarContent}
        </Drawer>
      ) : (
        <Box component="aside" sx={{ width: drawerWidth, flexShrink: 0, transition: "width 0.25s cubic-bezier(0.4, 0, 0.2, 1)", position: "sticky", top: 0, height: "100vh", zIndex: 1050 }}>
          {sidebarContent}
        </Box>
      )}

      <Box sx={{ flexGrow: 1, minWidth: 0, display: "flex", flexDirection: "column" }}>
        {impersonation && (
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ px: { xs: 1.5, md: 2.5 }, py: 0.75, bgcolor: "#ff6d00", color: "#fff" }}>
            <VisibilityRoundedIcon fontSize="small" />
            <Typography variant="body2" fontWeight={800}>حالت مشاهده — وارد شده با هویت {impersonation.displayName} (@{impersonation.username})</Typography>
            <Box flexGrow={1} />
            <Button size="small" startIcon={<SwapHorizRoundedIcon />} onClick={exitImpersonation} sx={{ bgcolor: "#fff", color: "#e65100", fontWeight: 800 }}>بازگشت به حساب مدیر</Button>
          </Stack>
        )}

        <AppBar position="sticky" elevation={0} sx={{ bgcolor: "rgba(255, 255, 255, 0.86)", backdropFilter: "blur(16px)", borderBottom: "1px solid rgba(223, 102, 116, 0.18)", color: "#251F2D" }}>
          <Toolbar sx={{ gap: 1, minHeight: 64, px: { xs: 1.5, md: 3 } }}>
            {isMobile && (
              <IconButton color="inherit" edge="start" aria-label="باز کردن منوی کناری" onClick={() => setMobileOpen(true)} sx={{ bgcolor: "#FDECEF", color: "#B83B52" }}>
                <MenuRoundedIcon />
              </IconButton>
            )}
            <Tooltip title="مشاهده سایت عمومی">
              <Button href="/" size="small" startIcon={<PublicRoundedIcon fontSize="small" />} sx={{ color: "#5C4952", fontWeight: 700, borderRadius: "12px", px: 1.5, "&:hover": { bgcolor: "rgba(223, 102, 116, 0.08)", color: "#B83B52" } }}>
                سایت عمومی
              </Button>
            </Tooltip>

            <Box flexGrow={1} />

            {/* فاز ۱۲۶ — زبان رابط کاربری */}
            <Tooltip title={t("header.language")}>
              <IconButton color="inherit" size="small" onClick={(e) => setLangAnchor(e.currentTarget)}
                aria-label={t("header.language")}>
                <LanguageRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Menu anchorEl={langAnchor} open={Boolean(langAnchor)} onClose={() => setLangAnchor(null)}
              PaperProps={{ sx: { mt: 1, minWidth: 160, borderRadius: "14px", p: 0.5 } }}>
              {LANGS.map((l) => (
                <MenuItem key={l.code} selected={lang === l.code} onClick={() => { setLang(l.code); setLangAnchor(null); }}
                  sx={{ borderRadius: "10px", fontWeight: lang === l.code ? 800 : 600 }}>
                  {l.label}
                </MenuItem>
              ))}
            </Menu>

            {/* فاز ۱۲۶ — پنل شخصی‌سازی و توان‌خواهی */}
            <Tooltip title={t("header.accessibility")}>
              <IconButton color="inherit" size="small" onClick={openA11yPanel}
                aria-label={t("header.accessibility")}>
                <AccessibilityNewRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <NotificationBell />
            <Tooltip title="اعلان‌ها">
              <IconButton color="inherit" size="small" onClick={() => navigate("/notifications")}>
                <NotificationsNoneRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>

            <Button
              onClick={(e) => setUserMenuAnchor(e.currentTarget)}
              endIcon={<KeyboardArrowDownRoundedIcon />}
              sx={{
                borderRadius: "16px", px: 1.5, py: 0.65,
                background: impersonation ? "linear-gradient(135deg, #ff6d00, #ff9100)" : "linear-gradient(135deg, rgba(223, 102, 116, 0.12) 0%, rgba(246, 195, 172, 0.24) 100%)",
                border: "1.5px solid rgba(223, 102, 116, 0.32)",
                color: impersonation ? "#fff" : "#8E1F3A",
                fontWeight: 800,
                boxShadow: "0 4px 12px rgba(223, 102, 116, 0.14)",
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center">
                <Avatar sx={{ width: 28, height: 28, fontSize: 13, fontWeight: 900, background: "linear-gradient(135deg, #9F2B48 0%, #DF6674 100%)", color: "#fff" }}>
                  {displayName.charAt(0)}
                </Avatar>
                <Typography variant="body2" fontWeight={800} sx={{ maxWidth: 140 }} noWrap>{displayName}</Typography>
              </Stack>
            </Button>

            <Menu
              anchorEl={userMenuAnchor}
              open={Boolean(userMenuAnchor)}
              onClose={() => setUserMenuAnchor(null)}
              anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
              transformOrigin={{ vertical: "top", horizontal: "left" }}
              PaperProps={{ sx: { mt: 1, minWidth: 235, borderRadius: "18px", bgcolor: "rgba(255, 255, 255, 0.96)", backdropFilter: "blur(16px)", border: "1px solid rgba(223, 102, 116, 0.25)", boxShadow: "0 18px 40px rgba(184, 59, 82, 0.18)", p: 0.5 } }}
            >
              <Box sx={{ px: 2, py: 1.2 }}>
                <Typography variant="subtitle2" fontWeight={900}>{displayName}</Typography>
                {accountQ.data?.email && <Typography variant="caption" color="text.secondary" dir="ltr" display="block">{accountQ.data.email}</Typography>}
              </Box>
              <Divider sx={{ my: 0.5 }} />
              <MenuItem onClick={() => { setUserMenuAnchor(null); setPfSaved(false); setPfError(null); setProfileDialogOpen(true); }} sx={{ borderRadius: "12px", py: 1, fontWeight: 700 }}>
                <ListItemIcon sx={{ color: "#B83B52" }}><AccountCircleRoundedIcon fontSize="small" /></ListItemIcon>
                پروفایل من (ویرایش اطلاعات)
              </MenuItem>
              {!impersonation && (
                <MenuItem onClick={() => { setUserMenuAnchor(null); navigate("/change-password"); }} sx={{ borderRadius: "12px", py: 1, fontWeight: 700 }}>
                  <ListItemIcon sx={{ color: "#5C4952" }}><LockResetRoundedIcon fontSize="small" /></ListItemIcon>
                  تغییر رمز عبور
                </MenuItem>
              )}
              <Divider sx={{ my: 0.5 }} />
              <MenuItem onClick={doLogout} sx={{ borderRadius: "12px", py: 1, fontWeight: 800, color: "error.main" }}>
                <ListItemIcon sx={{ color: "error.main" }}><LogoutRoundedIcon fontSize="small" /></ListItemIcon>
                {impersonation ? "بازگشت به حساب مدیر" : "خروج از سامانه"}
              </MenuItem>
            </Menu>
          </Toolbar>
        </AppBar>

        <Container maxWidth="lg" sx={{ mt: 3.5, pb: 6, flexGrow: 1 }}>
          {children}
        </Container>
      </Box>

      <Dialog open={profileDialogOpen} onClose={() => setProfileDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: "24px", p: 1, border: "1.5px solid rgba(223, 102, 116, 0.25)" } }}>
        <DialogTitle sx={{ fontWeight: 900, color: "#8E1F3A", display: "flex", alignItems: "center", gap: 1 }}>
          <AccountCircleRoundedIcon />
          پروفایل من
          {pfSaved && <Chip size="small" color="success" label="ذخیره شد" sx={{ mr: "auto" }} />}
        </DialogTitle>
        <form onSubmit={(e) => { e.preventDefault(); setPfSaved(false); saveProfile.mutate(); }}>
          <DialogContent>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              {pfError && <Alert severity="error" onClose={() => setPfError(null)}>{pfError}</Alert>}
              <TextField size="small" fullWidth required label="نام نمایشی" value={pfName} onChange={(e) => { setPfSaved(false); setPfName(e.target.value); }} />
              <TextField size="small" fullWidth label="ایمیل" value={pfEmail} onChange={(e) => { setPfSaved(false); setPfEmail(e.target.value); }} slotProps={{ htmlInput: { dir: "ltr" } }} />
              <TextField size="small" fullWidth multiline minRows={3} label="معرفی کوتاه" value={pfBio} onChange={(e) => { setPfSaved(false); setPfBio(e.target.value); }} helperText="این متن در پروفایل و گفتگوی آنلاین شما نمایش داده می‌شود" />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2.5 }}>
            <Button onClick={() => setProfileDialogOpen(false)} color="inherit" sx={{ fontWeight: 700 }}>بستن</Button>
            <Button type="submit" variant="contained" disabled={pfName.trim().length === 0 || saveProfile.isPending} sx={{ borderRadius: "14px", px: 3, fontWeight: 800, background: "linear-gradient(135deg, #9F2B48 0%, #DF6674 100%)" }}>
              {saveProfile.isPending ? "در حال ذخیره…" : "ذخیره پروفایل"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
      <AccessibilityPanel />
    </Box>
  );
}


