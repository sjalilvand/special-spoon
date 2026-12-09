// فاز ۱۲۳ — کارت شیشه‌ای دارای عمق سه‌بعدی با واکنش به حرکت نشانگر (بند ۲.۱ سند بازطراحی)
// رندر تطبیقی (بند ۶): روی دستگاه‌های لمسی/کم‌توان tilt با CSS ساکن و هور ساده جایگزین می‌شود
import React, { useRef, useState } from "react";
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import { calmTokens } from "../../theme";

export interface TiltCard3DProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  onClick?: () => void;
  accent?: string;          // رنگ شیشهٔ هالهٔ پشت کارت
  maxWidth?: number | string;
}

const prefersReducedMotion =
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** حس عمق: چرخش محدود (±۷ درجه) بر اساس موقعیت نشانگر روی کارت */
export default function TiltCard3D({
  title, subtitle, icon, action, onClick,
  accent = calmTokens.primary.light, maxWidth = "100%",
}: TiltCard3DProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [hover, setHover] = useState(false);

  const onMove = (e: React.PointerEvent) => {
    if (prefersReducedMotion || e.pointerType === "touch" || !ref.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;   // ۰ تا ۱ → -۰.۵ تا +۰.۵
    const py = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: -py * 10, ry: px * 10 });
  };

  return (
    <Box
      ref={ref}
      onClick={onClick}
      onPointerMove={onMove}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => { setHover(false); setTilt({ rx: 0, ry: 0 }); }}
      sx={{
        position: "relative", maxWidth, cursor: onClick ? "pointer" : "default",
        perspective: 900, "&:focus-visible": { outline: `2px solid ${calmTokens.primary.light}` },
      }}
    >
      {/* هالهٔ رنگی پشت کارت — حس لایه‌بندی فضایی */}
      <Box
        aria-hidden
        sx={{
          position: "absolute", inset: -8, borderRadius: `${calmTokens.radiusCard + 8}px`,
          background: `radial-gradient(60% 90% at 70% 20%, ${alpha(accent, 0.28)} 0%, transparent 70%)`,
          filter: "blur(14px)", opacity: hover ? 0.9 : 0.55, transition: "opacity .35s ease",
        }}
      />
      <Box
        sx={{
          position: "relative",
          borderRadius: `${calmTokens.radiusCard}px`,
          p: 2.5,
          display: "flex", alignItems: "center", gap: 2, flexWrap: "wrap",
          background: calmTokens.glass.light,
          backdropFilter: calmTokens.glassBlur,
          border: "1px solid rgba(15, 118, 110, 0.16)",
          boxShadow: hover ? calmTokens.elevation.light
            : "0 10px 24px -14px rgba(15, 23, 42, 0.18)",
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(${hover ? 6 : 0}px)`,
          transformStyle: "preserve-3d",
          transition: "transform .18s ease-out, box-shadow .25s ease",
          willChange: "transform",
        }}
      >
        {icon && (
          <Box sx={{ transform: "translateZ(28px)", lineHeight: 0, color: accent }}>
            {icon}
          </Box>
        )}
        <Box sx={{ flexGrow: 1, minWidth: 180, transform: "translateZ(14px)" }}>
          <Box sx={{ fontWeight: 800, fontSize: 15.5, color: "text.primary" }}>{title}</Box>
          {subtitle && (
            <Box sx={{ fontSize: 12.5, color: "text.secondary", mt: 0.5 }}>{subtitle}</Box>
          )}
        </Box>
        {action && (
          <Box sx={{ transform: "translateZ(20px)" }} onClick={(e) => e.stopPropagation()}>
            {action}
          </Box>
        )}
      </Box>
    </Box>
  );
}
