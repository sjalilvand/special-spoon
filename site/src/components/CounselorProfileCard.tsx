/**
 * فاز ۱۲۸ — قالب کارت مشخصات مشاور بر پایهٔ طرح تأییدشدهٔ کارفرما:
 * کارت سفید با حاشیهٔ صورتی، کمان تزئینی بالای کارت (شال صورتی + هلال‌های
 * هلویی + بیضی فیروزه‌ای)، عکس دایره‌ای بزرگ که روی لبهٔ بالای کارت می‌نشیند
 * و همهٔ مشخصات داخل کارت؛ انتهای کارت با گردی بزرگ و نوار صورتی.
 *
 * عکس پیش‌فرض (وقتی مشاور عکس ثبت‌شده نداشته باشد): پگاه برومند —
 * assets/counselors/default-counselor.jpg
 */
import { Box, Chip, Paper, Stack, Typography } from "@mui/material";
import type { ReactNode } from "react";

export const DEFAULT_COUNSELOR_PHOTO = "/assets/counselors/default-counselor.jpg";

const BORDER = "#F3A7C3";

/** کمان تزئینی بالای کارت — بازسازی لایه‌های طرح: شال صورتی، هلال‌های هلویی، بیضی فیروزه‌ای */
function TopArc() {
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="0 0 400 104"
      preserveAspectRatio="none"
      sx={{
        position: "absolute", top: 0, left: 0, right: 0, width: "100%",
        height: { xs: 84, md: 104 }, display: "block", pointerEvents: "none",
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
      {/* شال صورتی — نوار عریض بالای کارت با لبهٔ منحنی */}
      <path d="M0,0 H400 V34 C332,78 300,86 200,88 C100,86 68,78 0,34 Z" fill="url(#cpc-rose)" />
      {/* هلال‌های هلویی دو طرف */}
      <path d="M0,0 H86 C58,26 30,38 0,40 Z" fill="url(#cpc-peach)" />
      <path d="M400,0 H314 C342,26 370,38 400,40 Z" fill="url(#cpc-peach)" />
      {/* بیضی فیروزه‌ای مرکز */}
      <ellipse cx="200" cy="52" rx="52" ry="16" fill="url(#cpc-teal)" opacity="0.9" />
    </Box>
  );
}

export interface CounselorProfileCardProps {
  name: string;
  photoUrl?: string | null;
  subtitle?: string | null;
  chips?: string[];
  ratingNode?: ReactNode;
  children?: ReactNode;
  className?: string;
  variant?: "card" | "profile";
  onClick?: () => void;
}

export default function CounselorProfileCard({
  name, photoUrl, subtitle, chips = [], ratingNode, children, className, variant = "card", onClick,
}: CounselorProfileCardProps) {
  const isProfile = variant === "profile";
  const photo = photoUrl || DEFAULT_COUNSELOR_PHOTO;
  const photoSize = isProfile ? { xs: 116, md: 148 } : { xs: 96, md: 116 };
  const arcH = isProfile ? { xs: 104, md: 128 } : { xs: 84, md: 104 };
  const overlap = isProfile ? { xs: -58, md: -74 } : { xs: -48, md: -58 };

  return (
    <Box
      className={className}
      onClick={onClick}
      sx={{
        position: "relative", height: "100%", display: "flex", flexDirection: "column",
        pt: `${Math.abs(overlap.xs as number) + 14}px`,
      }}
    >
      {/* عکس دایره‌ای روی لبهٔ بالای کارت — سمت شروع (راست در RTL مثل طرح) */}
      <Box
        component="img"
        src={photo}
        alt={name}
        sx={{
          position: "absolute", top: { xs: -48, md: -58 },
          insetInlineStart: { xs: 16, md: 22 },
          width: photoSize, height: photoSize, borderRadius: "50%", objectFit: "cover",
          border: "5px solid #fff", outline: `2px solid ${BORDER}`,
          boxShadow: "0 14px 30px rgba(190,24,93,.24)",
          bgcolor: "#fdf2f6", zIndex: 2,
        }}
      />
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
            pt: { xs: `${arcH.xs as number - 18}px`, md: `${arcH.md as number - 22}px` },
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
