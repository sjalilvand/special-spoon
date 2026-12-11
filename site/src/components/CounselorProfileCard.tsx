/**
 * فاز ۱۲۸/۱۲۹ — قالب کارت مشخصات مشاور بر پایهٔ طرح تأییدشدهٔ کارفرما:
 * کارت سفید با حاشیهٔ صورتی، کمان تزئینی بالای کارت (شال صورتی + هلال‌های
 * هلویی + بیضی فیروزه‌ای)، عکس دایره‌ای بزرگ که عمدتاً روی گوشهٔ بالای کارت
 * می‌نشیند و همهٔ مشخصات داخل کارت؛ انتهای کارت با گردی بزرگ و نوار صورتی.
 *
 * فاز ۱۲۹:
 * - عکس پیش‌فرض (پگاه برومند) فقط برای مشاوری با نام «پگاه برومند» استفاده
 *   می‌شود؛ سایر مشاوران تا زمان ثبت عکس در پنل، آواتار حرفی می‌گیرند.
 * - هندسهٔ قالب مطابق طرح پیوست اصلاح شد: کمان با خم ملایم‌تر و عکس دایره‌ای
 *   روی لبهٔ کارت (فقط کمی بیرون‌زده)، نه شناور بالای کارت.
 */
import { Avatar, Box, Chip, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

export const DEFAULT_COUNSELOR_PHOTO = "/assets/counselors/default-counselor.jpg";
export const DEFAULT_PHOTO_COUNSELOR_NAME = "پگاه برومند";

/** نرمال‌سازی سادهٔ نام برای تطبیق (ي→ی، ك→ک، نیم‌فاصله، فاصله‌های تکراری) */
function normName(s: string): string {
  return s
    .replace(/\u064A/g, "\u06CC")
    .replace(/\u0643/g, "\u06A9")
    .replace(/\u200C/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * عکس نمایش‌داده‌شدهٔ مشاور: اگر photo_url در پنل ثبت شده باشد همان استفاده
 * می‌شود؛ وگرنه فقط برای «پگاه برومند» عکس پیش‌فرض برمی‌گردد و برای سایر
 * مشاوران null (آواتار حرفی).
 */
export function counselorPhoto(c: { name: string; photo_url?: string | null }): string | null {
  if (c.photo_url) return c.photo_url;
  if (normName(c.name).includes(normName(DEFAULT_PHOTO_COUNSELOR_NAME))) return DEFAULT_COUNSELOR_PHOTO;
  return null;
}

const BORDER = "#F3A7C3";

/** کمان تزئینی بالای کارت — بازسازی لایه‌های طرح: هلال‌های هلویی گوشه‌ها، شال صورتی، بیضی فیروزه‌ای مرکزی */
function TopArc() {
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="0 0 400 120"
      preserveAspectRatio="none"
      sx={{
        position: "absolute", top: 0, left: 0, right: 0, width: "100%",
        height: { xs: 100, md: 120 }, display: "block", pointerEvents: "none",
      }}
    >
      <defs>
        <linearGradient id="cpc-rose" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#F06BAB" />
          <stop offset="55%" stopColor="#EC4899" />
          <stop offset="100%" stopColor="#BE185D" />
        </linearGradient>
        <linearGradient id="cpc-peach" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FBDCD2" />
          <stop offset="100%" stopColor="#F3B49B" />
        </linearGradient>
        <linearGradient id="cpc-teal" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#9AE6D2" />
          <stop offset="100%" stopColor="#D9F3EA" />
        </linearGradient>
      </defs>
      {/* هلال‌های هلویی دو طرف — زیر شال صورتی، لبه‌هایشان بیرون می‌زند */}
      <ellipse cx="40" cy="46" rx="95" ry="40" transform="rotate(24 40 46)" fill="url(#cpc-peach)" />
      <ellipse cx="360" cy="46" rx="95" ry="40" transform="rotate(-24 360 46)" fill="url(#cpc-peach)" />
      {/* شال صورتی — نوار عریض بالای کارت با لبهٔ منحنی ملایم */}
      <path d="M0,0 H400 V54 C312,92 88,92 0,54 Z" fill="url(#cpc-rose)" />
      {/* بیضی فیروزه‌ای مرکز */}
      <ellipse cx="200" cy="74" rx="44" ry="12.5" fill="url(#cpc-teal)" opacity="0.92" />
    </Box>
  );
}

export interface CounselorProfileCardProps {
  name: string;
  /** عکس مشاور — از helper counselorPhoto؛ اگر null باشد آواتار حرفی نشان داده می‌شود */
  photoUrl?: string | null;
  /** حرف اول نام برای آواتار حرفی (وقتی عکسی وجود ندارد) */
  avatarLetter?: string | null;
  subtitle?: string | null;
  chips?: string[];
  ratingNode?: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "card" | "profile";
  onClick?: () => void;
}

export default function CounselorProfileCard({
  name, photoUrl, avatarLetter, subtitle, chips = [], ratingNode, children, className, variant = "card", onClick,
}: CounselorProfileCardProps) {
  const isProfile = variant === "profile";
  const photoSize = isProfile ? { xs: 120, md: 148 } : { xs: 96, md: 108 };
  const arcH = isProfile ? { xs: 112, md: 132 } : { xs: 100, md: 120 };
  // عکس عمدتاً روی کارت می‌نشیند (مطابق طرح) و فقط ~۲۰px بالای لبه بیرون می‌زند
  const photoTop = isProfile ? { xs: -24, md: -28 } : { xs: -20, md: -22 };

  return (
    <Box
      className={className}
      onClick={onClick}
      sx={{
        position: "relative", height: "100%", display: "flex", flexDirection: "column",
        pt: `${(isProfile ? 24 : 20) + 14}px`,
      }}
    >
      {/* فریم دایره‌ای عکس/آواتار روی گوشهٔ بالای کارت — سمت شروع (راست در RTL مثل طرح) */}
      {photoUrl ? (
        <Box
          component="img"
          src={photoUrl}
          alt={name}
          sx={{
            position: "absolute", top: photoTop,
            insetInlineStart: { xs: 16, md: 20 },
            width: photoSize, height: photoSize, borderRadius: "50%", objectFit: "cover",
            border: "5px solid #fff", outline: `2px solid ${BORDER}`,
            boxShadow: "0 14px 30px rgba(190,24,93,.24)",
            bgcolor: "#fdf2f6", zIndex: 2,
          }}
        />
      ) : (
        avatarLetter && (
          <Avatar
            sx={{
              position: "absolute", top: photoTop,
              insetInlineStart: { xs: 16, md: 20 },
              width: photoSize, height: photoSize,
              fontSize: isProfile ? 48 : 36, fontWeight: 800, color: "#fff",
              background: "linear-gradient(135deg,#BE185D,#831843)",
              border: "5px solid #fff", outline: `2px solid ${BORDER}`,
              boxShadow: "0 14px 30px rgba(190,24,93,.24)",
              zIndex: 2,
            }}
          >
            {avatarLetter}
          </Avatar>
        )
      )}
      <Paper
        elevation={0}
        sx={{
          position: "relative", overflow: "hidden", flex: 1,
          display: "flex", flexDirection: "column",
          borderRadius: { xs: "20px 20px 44px 44px", md: "24px 24px 64px 64px" },
          border: `2px solid ${BORDER}`,
          background: "linear-gradient(175deg,#ffffff 0%,#fffafc 62%,#fdf3f7 100%)",
          boxShadow: "0 18px 44px rgba(124,39,64,.12)",
          pb: isProfile ? 4 : 3.4,
        }}
      >
        <TopArc />
        {/* نوار صورتی انتهای کارت — مطابق قطرهٔ طرح */}
        <Box
          aria-hidden
          sx={{
            position: "absolute", bottom: 6, insetInline: 10, height: 9,
            borderRadius: "0 0 40px 40px",
            background: "linear-gradient(90deg,#F9A8C4,#EC4899 55%,#BE185D)",
            opacity: 0.9,
          }}
        />
        <Stack
          spacing={isProfile ? 1.2 : 0.9}
          alignItems="center"
          sx={{
            position: "relative", zIndex: 1, textAlign: "center",
            px: { xs: 2.2, md: 3 },
            pt: { xs: `${arcH.xs as number - 16}px`, md: `${arcH.md as number - 20}px` },
            display: "flex", flexDirection: "column", flex: 1,
          }}
        >
          <Typography
            variant={isProfile ? "h4" : "h6"}
            fontWeight={800}
            color="primary.main"
            sx={{ px: isProfile ? { xs: 0, md: 14 } : 0, lineHeight: 1.3 }}
          >
            {name}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={isProfile ? { fontSize: 15 } : { fontSize: 13 }}>
              {subtitle}
            </Typography>
          )}
          {chips.length > 0 && (
            <Stack direction="row" spacing={0.8} justifyContent="center" flexWrap="wrap" useFlexGap sx={{ mt: 0.4 }}>
              {chips.map((label, i) => (
                <Chip
                  key={`${label}-${i}`}
                  size="small"
                  variant={i === 0 ? "filled" : "outlined"}
                  label={label}
                  sx={{
                    fontWeight: 700,
                    ...(i === 0
                      ? { bgcolor: "#faeef1", color: "primary.main", border: "1px solid #f0d9df" }
                      : { fontSize: 11.5, borderColor: "#eccdd6" }),
                  }}
                />
              ))}
            </Stack>
          )}
          {ratingNode && (
            <Stack direction="row" spacing={0.75} alignItems="center" justifyContent="center" sx={{ mt: isProfile ? 1 : 1.1 }}>
              {ratingNode}
            </Stack>
          )}
          <Box sx={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", width: "100%", mt: 1.2 }}>
            {children}
          </Box>
        </Stack>
      </Paper>
    </Box>
  );
}
