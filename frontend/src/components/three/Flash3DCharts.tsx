import React from "react";
import { Box, Chip, Paper, Stack, Typography } from "@mui/material";

export interface FlowStep3D {
  step: number;
  title: string;
  subtitle?: string;
  status: "done" | "active" | "pending";
}

/**
 * نمودار فلش و مسیر گام‌به‌گام سه‌بعدی با انیمیشن جریان نور (Flash Pulse)
 * سازگار با RTL و بدون نیاز به WebGL سنگین برای عملکرد سریع روی موبایل و دسکتاپ
 */
export function Flash3DFlowPipeline({
  title,
  steps,
}: {
  title: string;
  steps: FlowStep3D[];
}) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2.5,
        borderRadius: 4,
        background: "linear-gradient(135deg, rgba(14,116,144,0.06) 0%, rgba(16,185,129,0.08) 100%)",
        border: "1px solid rgba(14,116,144,0.18)",
        boxShadow: "0 14px 34px -12px rgba(15, 23, 42, 0.14)",
        overflowX: "auto",
      }}
    >
      <Typography variant="subtitle1" fontWeight={800} mb={2} color="primary.dark">
        {title}
      </Typography>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: 1.5,
          minWidth: 680,
          pb: 1,
          perspective: "1000px",
        }}
      >
        {steps.map((s, idx) => {
          const isDone = s.status === "done";
          const isActive = s.status === "active";
          return (
            <React.Fragment key={s.step}>
              <Box
                sx={{
                  flex: 1,
                  p: 1.75,
                  borderRadius: 3,
                  position: "relative",
                  transform: isActive ? "translateY(-4px) rotateX(4deg)" : "rotateX(2deg)",
                  transition: "all 0.35s cubic-bezier(0.22, 1, 0.36, 1)",
                  background: isDone
                    ? "linear-gradient(145deg, #0d9488, #0f766e)"
                    : isActive
                    ? "linear-gradient(145deg, #0284c7, #0369a1)"
                    : "#ffffff",
                  color: isDone || isActive ? "#fff" : "text.primary",
                  boxShadow: isActive
                    ? "0 14px 28px -6px rgba(2,132,199,0.45), inset 0 1px 1px rgba(255,255,255,0.4)"
                    : isDone
                    ? "0 10px 20px -6px rgba(13,148,136,0.35)"
                    : "0 6px 16px -4px rgba(15,23,42,0.08)",
                  border: "1px solid",
                  borderColor: isActive ? "#38bdf8" : isDone ? "#2dd4bf" : "divider",
                  "&:hover": {
                    transform: "translateY(-6px) scale(1.02)",
                  },
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="center" mb={0.5}>
                  <Chip
                    size="small"
                    label={`گام ${s.step.toLocaleString("fa-IR")}`}
                    sx={{
                      height: 20,
                      fontSize: 11,
                      fontWeight: 700,
                      bgcolor: isDone || isActive ? "rgba(255,255,255,0.22)" : "action.hover",
                      color: isDone || isActive ? "#fff" : "text.secondary",
                    }}
                  />
                  <Typography variant="caption" fontWeight={800}>
                    {isDone ? "✓ تکمیل" : isActive ? "● جاری" : "○ در انتظار"}
                  </Typography>
                </Stack>
                <Typography variant="body2" fontWeight={800} sx={{ lineHeight: 1.4 }}>
                  {s.title}
                </Typography>
                {s.subtitle && (
                  <Typography
                    variant="caption"
                    display="block"
                    sx={{ opacity: 0.85, mt: 0.4, fontSize: 11 }}
                  >
                    {s.subtitle}
                  </Typography>
                )}
              </Box>

              {idx < steps.length - 1 && (
                <Box
                  sx={{
                    width: 34,
                    height: 8,
                    borderRadius: 4,
                    position: "relative",
                    overflow: "hidden",
                    bgcolor: isDone ? "rgba(13,148,136,0.28)" : "rgba(148,163,184,0.28)",
                    flexShrink: 0,
                    "&::after": {
                      content: '""',
                      position: "absolute",
                      top: 0,
                      right: "-100%",
                      width: "100%",
                      height: "100%",
                      background:
                        "linear-gradient(90deg, transparent, rgba(56,189,248,0.95), transparent)",
                      animation: "flashFlowRtl 1.8s infinite linear",
                    },
                    "@keyframes flashFlowRtl": {
                      "0%": { right: "-100%" },
                      "100%": { right: "100%" },
                    },
                  }}
                />
              )}
            </React.Fragment>
          );
        })}
      </Box>
    </Paper>
  );
}

/**
 * نمودار میله‌ای ایزومتریک سه‌بعدی (3D Isometric Bar Chart) با انیمیشن ورود
 */
export function Bar3DChart({
  title,
  items,
}: {
  title: string;
  items: { label: string; value: number; max: number; color?: string }[];
}) {
  return (
    <Paper
      elevation={0}
      sx={{
        p: 2.5,
        borderRadius: 4,
        border: "1px solid",
        borderColor: "divider",
        background: "linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)",
        boxShadow: "0 12px 30px -10px rgba(15,23,42,0.1)",
      }}
    >
      <Typography variant="subtitle1" fontWeight={800} mb={2}>
        {title}
      </Typography>
      <Box
        sx={{
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "space-around",
          height: 210,
          pt: 3,
          px: 1,
          gap: 2,
          borderBottom: "2px solid",
          borderColor: "divider",
        }}
      >
        {items.map((it, i) => {
          const pct = Math.min(100, Math.max(8, Math.round((it.value / Math.max(1, it.max)) * 100)));
          const c = it.color || ["#0284c7", "#0d9488", "#7c3aed", "#d97706", "#e11d48"][i % 5];
          return (
            <Stack key={it.label} alignItems="center" sx={{ flex: 1, maxWidth: 84 }}>
              <Typography variant="caption" fontWeight={800} mb={0.75} color="text.primary">
                {it.value.toLocaleString("fa-IR")}
              </Typography>
              <Box
                sx={{
                  width: 38,
                  height: `${pct * 1.45}px`,
                  borderRadius: "8px 8px 2px 2px",
                  position: "relative",
                  background: `linear-gradient(135deg, ${c} 0%, ${c}cc 100%)`,
                  boxShadow: `-6px 6px 14px rgba(15,23,42,0.18), inset 2px 2px 4px rgba(255,255,255,0.45)`,
                  transform: "skewY(-4deg)",
                  transition: "height 0.7s cubic-bezier(0.34, 1.56, 0.64, 1), transform 0.25s",
                  "&::before": {
                    content: '""',
                    position: "absolute",
                    top: -6,
                    left: 3,
                    width: "100%",
                    height: 6,
                    bgcolor: c,
                    filter: "brightness(1.22)",
                    transform: "skewX(-45deg)",
                    borderRadius: "4px 4px 0 0",
                  },
                  "&::after": {
                    content: '""',
                    position: "absolute",
                    top: -3,
                    right: -6,
                    width: 6,
                    height: "100%",
                    bgcolor: c,
                    filter: "brightness(0.75)",
                    transform: "skewY(-45deg)",
                    borderRadius: "0 4px 4px 0",
                  },
                  "&:hover": {
                    transform: "skewY(-4deg) scaleY(1.05)",
                  },
                }}
              />
              <Typography
                variant="caption"
                fontWeight={700}
                textAlign="center"
                sx={{ mt: 1.25, fontSize: 11, color: "text.secondary" }}
              >
                {it.label}
              </Typography>
            </Stack>
          );
        })}
      </Box>
    </Paper>
  );
}
