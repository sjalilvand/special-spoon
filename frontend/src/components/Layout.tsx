// فاز ۴۷ - بازسازماندهی منوها: گروه‌بندی ۲۵ آیتم در ۷ منوی پایه‌ای با آیکون و توضیح
// هدف: رفع شلوغی/نامفهومی نوار بالا — نام گروه‌ها کوتاه، کدهای B در توضیح آیتم‌ها
import { ReactNode, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  AppBar, Box, Button, Chip, Collapse, Container, Divider, Drawer, IconButton, ListItemIcon,
  ListItemButton, ListItemText, List, Menu, MenuItem, Stack, Toolbar, Tooltip, Typography,
  useMediaQuery, useTheme,
} from "@mui/material";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import ConfirmationNumberRoundedIcon from "@mui/icons-material/ConfirmationNumberRounded";
import PersonAddAltRoundedIcon from "@mui/icons-material/PersonAddAltRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import VisibilityRoundedIcon from "@mui/icons-material/VisibilityRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import ArrowDropDownIcon from "@mui/icons-material/ArrowDropDown";
import DashboardRoundedIcon from "@mui/icons-material/DashboardRounded";
import FolderSharedRoundedIcon from "@mui/icons-material/FolderSharedRounded";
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
import {
  Assignment, Badge, ChatBubbleRounded, Dashboard as DashboardIcon, Description, Diversity3,
  DynamicForm, EventNote, FactCheck, Folder, Forum, Gavel, GroupAdd, HealthAndSafety,
  HelpOutline, HistoryEdu, Inbox, Insights, Map, MenuBook, Paid, PersonSearch, Psychology,
  QueryStats, Receipt, RequestQuote, Rule, ShieldRounded, SupportAgent, TrackChanges,
  UploadFile, Warning, Wallet, Web, VerifiedUser,
} from "@mui/icons-material";

// آیکون ویرایشگر تخصصی: VerifiedUser بدون ایمپورت وسط فایل
const VerifiedUserIconSafe = VerifiedUser;
const BrandIcon = Psychology;
import { useAuth } from "../auth/AuthContext";
import NotificationBell from "./NotificationBell";

type Roles = string[];

interface NavItem {
  label: string;
  code?: string;
  path: string;
  roles: Roles;
  /** فاز ۷۱: کلید پایدار در ماتریس منوها (backend menu_registry) — فقدان = بدون گیت ماتریس */
  menuKey?: string;
  icon: ReactNode;
  danger?: boolean;
}

interface NavGroup {
  label: string;
  icon: ReactNode;
  items: NavItem[];
}

const ALL_STAFF: Roles = ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR", "SYSTEM_ADMIN"];

/** نقشه منو — نقش‌ها عیناً از نسخه قبلی حفظ شده‌اند؛ فقط گروه‌بندی و برچسب تمیز شد */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: "میز کار",
    icon: <DashboardRoundedIcon />,
    items: [
      { label: "داشبورد عملیاتی", path: "/dashboard", roles: ALL_STAFF, menuKey: "dashboard", icon: <DashboardIcon /> },
      // فاز ۵۹: کارتابل شخصی هر حساب — نقش‌ها، سطح دسترسی و کارهای در جریان
      { label: "کارتابل من", path: "/cartable", roles: ALL_STAFF, menuKey: "cartable", icon: <Inbox /> },
      { label: "داشبورد مدیر", code: "B24", path: "/admin-dashboard", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "admin-dashboard", icon: <QueryStats /> },
      // فاز ۷۶: گزارش‌ساز و داشبوردساز — ابزار مدیریتی (مشاور عادی دادهٔ سازمان‌کل را نمی‌بیند)
      { label: "گزارش‌ساز و داشبورد", path: "/report-builder", roles: ["ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "SYSTEM_ADMIN", "DPO"], menuKey: "report-builder", icon: <Insights /> },
      { label: "گزارش انطباق DPO", path: "/dpo-report", roles: ["ORG_MANAGER", "SYSTEM_ADMIN", "DPO"], menuKey: "dpo-report", icon: <Gavel /> },
      // فاز ۵۲: چت آنلاین و مشاوره — همهٔ حساب‌های فعال (همکاران و متقاضیان)
      { label: "گفتگوی آنلاین", path: "/chat", roles: ["*"], menuKey: "chat", icon: <ChatBubbleRounded /> },
      // فاز ۶۱: فرم‌ساز و نظرسنجی — فرم‌های من برای همهٔ حساب‌ها
      { label: "فرم‌های من (نظرسنجی‌ها)", path: "/my-forms", roles: ["*"], menuKey: "my-forms", icon: <Assignment /> },
    ],
  },
  {
    label: "پرونده و درمان",
    icon: <FolderSharedRoundedIcon />,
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
    label: "پذیرش و مشتریان",
    icon: <PeopleAltRoundedIcon />,
    items: [
      { label: "متقاضیان", path: "/applicants", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "applicants", icon: <PersonSearch /> },
      // فاز ۸۸: فراخوان همکاری — مدیریت ثبت‌نام‌های فرم عمومی
      { label: "فراخوان همکاری", path: "/farakhan", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "farakhan", icon: <PersonAddAltRoundedIcon /> },
      // فاز ۵۵: پنل مشاهدهٔ گفتگوهای عمومی و امتیازها — پذیرش/مدیر
      { label: "گفتگوهای عمومی سایت", path: "/public-chats", roles: ["ORG_MANAGER", "RECEPTION", "SYSTEM_ADMIN"], menuKey: "public-chats", icon: <Forum /> },
      { label: "ورود اکسل", path: "/imports", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "imports", icon: <UploadFile /> },
    ],
  },
  {
    label: "محتوا و آموزش",
    icon: <SchoolRoundedIcon />,
    items: [
      { label: "دسته‌بندی موضوعی", code: "B32", path: "/topics", roles: ALL_STAFF, menuKey: "topics", icon: <Badge /> },
      { label: "محتوا و دوره‌ها", code: "B33–B36", path: "/learning", roles: ALL_STAFF, menuKey: "learning", icon: <MenuBook /> },
      { label: "مرکز آزمون روان‌شناسی", code: "B37", path: "/psych-tests", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION", "APPLICANT"], menuKey: "psych-tests", icon: <Psychology /> },
      // فاز ۷۰: آزمون‌های برگزارشده + پرونده‌های مشاوره کاربران
      { label: "آزمون‌های برگزارشده", path: "/psych-attempts", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION"], menuKey: "psych-attempts", icon: <ChecklistRoundedIcon /> },
      { label: "پرونده‌های مشاوره", path: "/counseling-files", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR", "COUNSELOR", "RECEPTION"], menuKey: "counseling-files", icon: <FolderSharedRoundedIcon /> },
    ],
  },
  {
    label: "مالی",
    icon: <AccountBalanceWalletRoundedIcon />,
    items: [
      { label: "سفارش و پرداخت", code: "B10", path: "/orders", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION"], menuKey: "orders", icon: <Paid /> },
      { label: "کیف پول", code: "B18", path: "/wallet", roles: ["*"], menuKey: "wallet", icon: <Wallet /> },
      { label: "حسابداری", code: "B22", path: "/accounting", roles: ["SYSTEM_ADMIN", "ORG_MANAGER"], menuKey: "accounting", icon: <Receipt /> },
      { label: "خدمات و تعرفه‌ها", path: "/services", roles: ALL_STAFF, menuKey: "services", icon: <RequestQuote /> },
    ],
  },
  {
    label: "سازمان و منابع",
    icon: <CorporateFareRoundedIcon />,
    items: [
      { label: "سازمان‌ها", code: "B21", path: "/organizations", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "organizations", icon: <CorporateFareRoundedIcon /> },
      // فاز ۱۱۲: پذیرش سازمانی — قواعد پذیرش، معرفی‌نامه‌ها و گزارش خدمات
      { label: "پذیرش سازمانی", path: "/org-intake", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "ORG_OFFICER", "TECHNICAL_SUPERVISOR", "FINANCE_OFFICER"], menuKey: "org-intake", icon: <Badge /> },
      // فاز ۱۱۲: معرفی‌نامه‌های سازمانی — کوپن سهمیهٔ جلسه/آزمون و تسویه
      { label: "معرفی‌نامه‌های سازمانی", path: "/org-referrals", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "org-referrals", icon: <ConfirmationNumberRoundedIcon /> },
      // فاز ۵۸: پنل آزمون‌های سازمانی — برنامهٔ ارزیابی + کارتابل سازمان
      { label: "آزمون‌های سازمانی", path: "/org-programs", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR", "APPLICANT"], menuKey: "org-programs", icon: <AssignmentTurnedInRoundedIcon /> },
      // فاز ۷۴: نتایج آزمون‌های برگزارشدهٔ سازمان‌ها — مدیر سازمان فقط سازمان خودش
      { label: "آزمون‌های برگزارشده سازمانی", path: "/org-exam-results", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR", "COUNSELOR"], menuKey: "org-exam-results", icon: <ChecklistRoundedIcon /> },
      { label: "مشاوران", path: "/counselors", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR"], menuKey: "counselors", icon: <Diversity3 /> },
      { label: "بازبینی صلاحیت", path: "/verification-reviews", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "TECHNICAL_SUPERVISOR"], menuKey: "verification-reviews", icon: <VerifiedUserIconSafe /> },
      { label: "شعب", code: "B31", path: "/branches", roles: ["SYSTEM_ADMIN", "ORG_MANAGER", "RECEPTION", "TECHNICAL_SUPERVISOR"], menuKey: "branches", icon: <Map /> },
    ],
  },
  {
    label: "سامانه و پشتیبانی",
    icon: <SettingsSuggestRoundedIcon />,
    items: [
      { label: "فرایندها (BPMN)", path: "/processes", roles: ALL_STAFF, menuKey: "processes", icon: <Insights /> },
      { label: "مانیتورینگ فرایندها", code: "B42", path: "/process-monitoring", roles: ALL_STAFF, menuKey: "process-monitoring", icon: <TrackChanges /> },
      // فاز ۶۱: فرم‌ساز و پاسخ‌ها — مدیر سازمان/سامانه
      { label: "فرم‌ساز و نظرسنجی", path: "/form-builder", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "form-builder", icon: <DynamicForm /> },
      { label: "پاسخ‌های فرم‌ها", path: "/form-responses", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "form-responses", icon: <FactCheck /> },
      // فاز ۸۳ج: فرم‌ساز گرافیکی ابزارهای آزمون — لانچر انتخاب ابزار سپس ویرایش
      // کامل (مشخصات/سؤال‌ها/تفسیرها/مقیاس‌ها) + پیش‌نمایش زنده قبل از اعمال
      { label: "فرم‌ساز آزمون‌ها", path: "/psych-tests/builder", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "psych-form-builder", icon: <EditNoteIcon /> },
      // فاز ۸۴: ویرایشگر صفحات عمومی سایت — پیش‌نویس/انتشار محتوا مثل وردپرس
      { label: "ویرایشگر صفحات عمومی", path: "/site-content", roles: ["ORG_MANAGER", "SYSTEM_ADMIN"], menuKey: "site-content-editor", icon: <DesignServicesRoundedIcon /> },
      { label: "پشتیبانی", code: "B23", path: "/support", roles: [...ALL_STAFF, "APPLICANT"], menuKey: "support", icon: <SupportAgent /> },
      { label: "دستیار هوشمند", path: "/assistant", roles: [...ALL_STAFF, "APPLICANT"], menuKey: "assistant", icon: <Forum /> },
      { label: "یکپارچه‌سازی‌ها", code: "B28", path: "/integrations", roles: ["SYSTEM_ADMIN", "ORG_MANAGER"], menuKey: "integrations", icon: <Web /> },
      { label: "کاربران", path: "/users", roles: ["SYSTEM_ADMIN"], menuKey: "users", icon: <GroupAdd /> },
      { label: "نقش‌ها و دسترسی‌ها", path: "/roles-permissions", roles: ["SYSTEM_ADMIN"], menuKey: "roles-permissions", icon: <ShieldRounded /> },
      { label: "رخدادهای امنیتی", path: "/audit-events", roles: ["SYSTEM_ADMIN"], menuKey: "audit-events", icon: <Description /> },
      // فاز ۸۲: دو لینک ایستا کلیددار شدند — ماتریس «نقش‌ها و دسترسی‌ها» حالا
      // نمایش منوی آن‌ها را برای هر نقش کنترل می‌کند (کلید غایب = پنهان).
      { label: "راهنمای سامانه", path: `${import.meta.env.BASE_URL}user-guide.html`, roles: ["*"], menuKey: "system-guide", icon: <HelpOutline /> },
      { label: "گزارش پیشرفت پروژه", path: `${import.meta.env.BASE_URL}project-status.html`, roles: ["*"], menuKey: "project-progress", icon: <MenuBook /> },
    ],
  },
];

function useNavVisibility(has: (rs: Roles) => boolean, menuPerms: Record<string, string> | null) {
  // فاز ۷۱: اولویت با ماتریس منوها است (کلیدِ غایب = پنهان)؛ اگر ماتریس هنوز
  // نرسیده (لود اولیه یا بک‌اند قدیمی) برچسب نقش‌های قبلی ملاک می‌ماند.
  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => {
      if (menuPerms) {
        return it.menuKey ? menuPerms[it.menuKey] !== undefined : true;
      }
      return it.roles.includes("*") || has(it.roles);
    }),
  })).filter((g) => g.items.length > 0);
  return visibleGroups;
}

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout, impersonation, exitImpersonation } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // فاز ۸۱ - ریسپانسیو شدن پنل: زیر md (موبایل/تبلت باریک) منوی کشویی اپی
  // به‌جای نوارِ اسکرول‌افقی که در موبایل نیمی از دکمه‌ها (اعلان، خروج، نام کاربر)
  // بیرون از دید بود و ضربه‌ها روی نوارِ در حال اسکرول گم می‌شد.
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const roles = user?.roles ?? [];
  const has = (rs: Roles) => rs.some((r) => roles.includes(r));
  // فاز ۷۱: ماتریس منوهای کاربر جاری — فیلتر منو + برچسب «فقط خواندن/دیدن»
  const menuPerms = user?.menu_permissions ?? null;
  const visibleGroups = useNavVisibility(has, menuPerms);
  const isApplicant = has(["APPLICANT"]);

  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openMobileGroup, setOpenMobileGroup] = useState<string | null>(null);

  const openMenu = (e: React.MouseEvent<HTMLElement>, label: string) => {
    setAnchorEl(e.currentTarget);
    setOpenGroup(label);
  };
  const closeMenu = () => {
    setAnchorEl(null);
    setOpenGroup(null);
  };
  const go = (path: string) => {
    closeMenu();
    // فاز ۴۹: فایل‌های HTML ایستا (راهنما/گزارش پیشرفت) با تب جدید باز می‌شوند
    if (path.endsWith(".html")) {
      window.open(path, "_blank", "noopener");
      return;
    }
    navigate(path);
  };
  const goMobile = (path: string) => {
    setMobileOpen(false);
    go(path);
  };
  const doLogout = async () => {
    setMobileOpen(false);
    if (impersonation) {
      exitImpersonation();
      return;
    }
    await logout();
    navigate("/login");
  };

  const groupActive = (g: NavGroup) =>
    g.items.some((it) => location.pathname === it.path || location.pathname.startsWith(it.path + "/"));

  const logoutTitle = impersonation ? "بازگشت به حساب مدیر" : "خروج از حساب";

  return (
    <Box minHeight="100vh" bgcolor="#fffafb">
      {/* فاز ۶۰: نوار «ورود با هویت کاربر» — بالاتر از همه تا در همهٔ صفحات دیده شود */}
      {impersonation && (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          sx={{
            px: { xs: 1.5, md: 2.5 }, py: 0.75,
            bgcolor: "#ff6d00", color: "#fff",
            boxShadow: "inset 0 -2px 0 rgba(0,0,0,.12)",
          }}
        >
          <VisibilityRoundedIcon fontSize="small" />
          <Typography variant="body2" fontWeight={800}>
            حالت مشاهده — وارد شده با هویت {impersonation.displayName} (@{impersonation.username})
          </Typography>
          <Typography variant="caption" sx={{ opacity: 0.92, display: { xs: "none", md: "block" } }}>
            همهٔ منوها و داده‌ها دقیقاً از نقطهٔ نظر این کاربر است؛ هر تغییری با نام او ثبت می‌شود.
          </Typography>
          <Box flexGrow={1} />
          <Button
            size="small"
            startIcon={<SwapHorizRoundedIcon />}
            onClick={exitImpersonation}
            sx={{
              bgcolor: "#fff", color: "#e65100", fontWeight: 800,
              "&:hover": { bgcolor: "#fff3e0" }, flexShrink: 0,
            }}
          >
            بازگشت به حساب مدیر
          </Button>
        </Stack>
      )}
      <AppBar position="static" elevation={1}>
        <Toolbar
          disableGutters
          sx={{
            gap: 0.5, px: { xs: 1, md: 2.5 },
            flexWrap: "nowrap",
            minHeight: { xs: 56, md: 62 }, alignItems: "center",
          }}
        >
          {/* فاز ۸۱: همبرگر موبایل — تمام منوها در کشوی اپی */}
          {isMobile && (
            <IconButton color="inherit" edge="start" aria-label="باز کردن منو" onClick={() => setMobileOpen(true)}>
              <MenuRoundedIcon />
            </IconButton>
          )}
          <Stack direction="row" alignItems="center" spacing={1} sx={{ flexShrink: 0, cursor: "pointer" }}
            onClick={() => navigate("/")}>
            <BrandIcon sx={{ display: { xs: "none", md: "block" } }} />
            <Typography variant="h6" sx={{ fontWeight: 800, whiteSpace: "nowrap" }}>رز دکتر</Typography>
          </Stack>
          <Tooltip title="مشاهده سایت عمومی">
            <IconButton color="inherit" size="small" href="/" sx={{ flexShrink: 0 }}>
              <PublicRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          {!isMobile && (
            <>
              <Divider orientation="vertical" flexItem sx={{ borderColor: "rgba(255,255,255,.25)", mx: 0.5, flexShrink: 0 }} />
              {isApplicant && (
                <Button color="inherit" startIcon={<PersonPanelRoundedIcon />} sx={{ flexShrink: 0 }}
                  onClick={() => navigate("/me")}>پنل من</Button>
              )}
              {visibleGroups.map((g) => {
                const active = groupActive(g);
                return (
                  <Button
                    key={g.label}
                    color="inherit"
                    disableElevation
                    endIcon={<ArrowDropDownIcon />}
                    onClick={(e) => openMenu(e, g.label)}
                    sx={{
                      flexShrink: 0, whiteSpace: "nowrap", px: 1.5, minWidth: 0,
                      bgcolor: active ? "rgba(255,255,255,.16)" : "transparent",
                      "&:hover": { bgcolor: "rgba(255,255,255,.12)" },
                    }}
                  >
                    <Stack direction="row" spacing={0.75} alignItems="center">
                      <Box component="span" sx={{ display: "inline-flex", lineHeight: 0 }}>
                        {g.icon}
                      </Box>
                      <span>{g.label}</span>
                    </Stack>
                  </Button>
                );
              })}
            </>
          )}

          <Box flexGrow={1} minWidth={8} />

          <NotificationBell />
          <Tooltip title="اعلان‌ها">
            <IconButton color="inherit" size="small" onClick={() => navigate("/notifications")}>
              <NotificationsNoneRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {!isMobile && (
            <>
              {/* فاز ۶۰: در حالت مشاهده تغییر رمز پنهان می‌شود تا رمز کاربر هدف اشتباهاً عوض نشود */}
              {!impersonation && (
                <Tooltip title="تغییر رمز عبور">
                  <IconButton color="inherit" size="small" onClick={() => navigate("/change-password")}>
                    <LockResetRoundedIcon fontSize="small" />
                  </IconButton>
                </Tooltip>
              )}
              {user && (
                <Chip
                  size="small"
                  sx={{
                    bgcolor: impersonation ? "#ff6d00" : "rgba(255,255,255,.22)",
                    color: "#fff", fontWeight: 700, flexShrink: 0,
                  }}
                  label={user.display_name}
                />
              )}
            </>
          )}
          <Tooltip title={logoutTitle}>
            <IconButton color="inherit" size="small" onClick={doLogout}>
              <LogoutRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Toolbar>
      </AppBar>

      {/* فاز ۸۱: کشوی ناوبری اپیِ موبایل — سربرگ کاربر + گروه‌های تاشو + اقدامات حساب.
          رندر شرطی (به‌جای تکیه بر انیمیشن خروج MUI): بستنِ هم‌زمان با ناوبری،
          هرگز paper را گیر‌افتاده روی صفحه باقی نمی‌گذارد. */}
      {mobileOpen && (
      <Drawer
        anchor="right"
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        PaperProps={{ sx: { width: 308, display: "flex", flexDirection: "column", bgcolor: "#fffafb" } }}
      >
        <Box sx={{ p: 2, bgcolor: "primary.main", color: "#fff" }}>
          <Stack direction="row" spacing={1} alignItems="center">
            <BrandIcon />
            <Box flexGrow={1}>
              <Typography fontWeight={800}>رز دکتر</Typography>
              <Typography variant="caption" sx={{ opacity: 0.9 }}>
                {user ? user.display_name : "پنل کاربری"}
              </Typography>
            </Box>
          </Stack>
          {user && (
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 1 }}>
              {roles.map((r) => (
                <Chip key={r} size="small" sx={{ bgcolor: "rgba(255,255,255,.2)", color: "#fff", height: 20, fontSize: 10 }} label={r} />
              ))}
            </Stack>
          )}
        </Box>
        <List component="nav" sx={{ flexGrow: 1, overflowY: "auto", py: 0.5 }}>
          {isApplicant && (
            <ListItemButton onClick={() => goMobile("/me")}>
              <ListItemIcon sx={{ minWidth: 38, color: "primary.main" }}><PersonPanelRoundedIcon /></ListItemIcon>
              <ListItemText primary="پنل من" primaryTypographyProps={{ fontWeight: 700 }} />
            </ListItemButton>
          )}
          {visibleGroups.map((g) => {
            const expanded = openMobileGroup === g.label;
            const active = groupActive(g);
            return (
              <Box key={g.label}>
                <ListItemButton
                  onClick={() => setOpenMobileGroup(expanded ? null : g.label)}
                  sx={{ bgcolor: active && !expanded ? "rgba(190,24,93,.07)" : "transparent" }}
                >
                  <ListItemIcon sx={{ minWidth: 38, color: active ? "primary.main" : "text.secondary" }}>{g.icon}</ListItemIcon>
                  <ListItemText primary={g.label} primaryTypographyProps={{ fontWeight: 800 }} />
                  {expanded ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
                </ListItemButton>
                <Collapse in={expanded} timeout="auto" unmountOnExit>
                  <List disablePadding>
                    {g.items.map((it) => (
                      <ListItemButton
                        key={it.path}
                        onClick={() => goMobile(it.path)}
                        selected={location.pathname === it.path}
                        sx={{ pl: 4, py: 0.75 }}
                      >
                        <ListItemIcon sx={{ minWidth: 34, color: it.danger ? "error.main" : "primary.main" }}>
                          {it.icon}
                        </ListItemIcon>
                        <ListItemText
                          primary={
                            <Stack direction="row" spacing={0.75} alignItems="center">
                              <Typography variant="body2" fontWeight={600}>{it.label}</Typography>
                              {it.code && <Chip size="small" variant="outlined" sx={{ height: 16, fontSize: 9 }} label={it.code} />}
                            </Stack>
                          }
                        />
                      </ListItemButton>
                    ))}
                  </List>
                </Collapse>
              </Box>
            );
          })}
        </List>
        <Divider />
        <List sx={{ pb: "calc(8px + env(safe-area-inset-bottom))" }}>
          <ListItemButton onClick={() => goMobile("/notifications")}>
            <ListItemIcon sx={{ minWidth: 38, color: "primary.main" }}><NotificationsNoneRoundedIcon /></ListItemIcon>
            <ListItemText primary="اعلان‌ها" primaryTypographyProps={{ fontWeight: 700 }} />
          </ListItemButton>
          {!impersonation && (
            <ListItemButton onClick={() => goMobile("/change-password")}>
              <ListItemIcon sx={{ minWidth: 38, color: "primary.main" }}><LockResetRoundedIcon /></ListItemIcon>
              <ListItemText primary="تغییر رمز عبور" primaryTypographyProps={{ fontWeight: 700 }} />
            </ListItemButton>
          )}
          {impersonation && (
            <ListItemButton onClick={doLogout}>
              <ListItemIcon sx={{ minWidth: 38, color: "warning.main" }}><SwapHorizRoundedIcon /></ListItemIcon>
              <ListItemText primary="بازگشت به حساب مدیر" primaryTypographyProps={{ fontWeight: 700 }} />
            </ListItemButton>
          )}
          {!impersonation && (
            <ListItemButton onClick={doLogout}>
              <ListItemIcon sx={{ minWidth: 38, color: "error.main" }}><LogoutRoundedIcon /></ListItemIcon>
              <ListItemText primary="خروج از حساب" primaryTypographyProps={{ fontWeight: 700 }} />
            </ListItemButton>
          )}
        </List>
      </Drawer>
      )}

      {/* منوی پایه‌ای گروه‌ها (فقط دسکتاپ — موبایل از کشو استفاده می‌کند).
          فاز ۸۱ - رندر شرطی: بستن منو هم‌زمان با navigate، ماشین‌حالت خروج Modal
          را در محیط واقعی هم گاهی گیر می‌انداخت → backdrop نامرئی می‌ماند و
          همهٔ کلیک‌های بعدی تا رفرش بی‌اثر می‌شد (عارضهٔ میدانی). با unmount
          فوری، این کلاس باگ کلاً حذف می‌شود. */}
      {!isMobile && anchorEl !== null && (
        <Menu
          anchorEl={anchorEl}
          open
          onClose={closeMenu}
          anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
          transformOrigin={{ vertical: "top", horizontal: "right" }}
          slotProps={{ paper: { sx: { minWidth: 260, maxHeight: "72vh", mt: 0.75 } } }}
        >
        {openGroup &&
          visibleGroups
            .find((g) => g.label === openGroup)!
            .items.map((it, idx) => (
              <span key={it.path}>
                {idx > 0 && <Divider sx={{ my: 0.25 }} />}
                <MenuItem
                  onClick={() => go(it.path)}
                  selected={location.pathname === it.path}
                  sx={{ py: 1 }}
                >
                  <ListItemIcon sx={{ minWidth: 38, color: it.danger ? "error.main" : "primary.main" }}>
                    {it.icon}
                  </ListItemIcon>
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} alignItems="center">
                        <Typography variant="body2" fontWeight={700}>{it.label}</Typography>
                        {it.code && (
                          <Chip size="small" variant="outlined" sx={{ height: 18, fontSize: 10 }} label={it.code} />
                        )}
                        {/* فاز ۷۱: نشانگر سطح فقط-خواندنی/نمایشی از ماتریس منوها */}
                        {menuPerms && it.menuKey && menuPerms[it.menuKey] !== "edit" && (
                          <Chip
                            size="small"
                            sx={{ height: 18, fontSize: 10 }}
                            color={menuPerms[it.menuKey] === "read" ? "info" : "default"}
                            variant="outlined"
                            label={menuPerms[it.menuKey] === "read" ? "فقط خواندن" : "فقط دیدن"}
                          />
                        )}
                      </Stack>
                    }
                  />
                </MenuItem>
              </span>
            ))}
        </Menu>
      )}

      <Container maxWidth="lg" sx={{ mt: 4, pb: 6 }}>
        {children}
      </Container>
    </Box>
  );
}
