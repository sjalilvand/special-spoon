// فاز ۱۲۳ — نمودار راداری سه‌بعدی نتایج آزمون (بند ۳.۱ سند بازطراحی):
// شبکهٔ چندضلعی با عمق CSS perspective، چرخش نرم با نشانگر و فهرست رنگ‌ها
// مطابق بند ۶ سند: نسخهٔ CSS-3D (بدون WebGL) — سبک و همیشه کارا؛ hover هر محور،
// درصد و برچسب سطح مقیاس را نشان می‌دهد.
import { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { calmTokens } from "../../theme";
import { levelColor } from "../PsychResultReport";

export interface RadarSlice {
  title: string;
  percent: number;      // ۰ تا ۱۰۰
  levelLabel?: string | null;
  color?: string | null;
  direction?: string;   // higher_worse | higher_better | balanced
}

const W = 420, H = 420, CX = 210, CY = 205, R = 148;

function polyPoints(values: number[]): string {
  const n = values.length;
  return values.map((v, i) => {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const r = (Math.min(100, Math.max(0, v)) / 100) * R;
    return `${(CX + r * Math.cos(a)).toFixed(1)},${(CY + r * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}

function ringPath(sides: number, factor: number): string {
  return polyPoints(Array(sides).fill(100 * factor));
}

export default function PsychRadar3DChart({ slices, title }: { slices: RadarSlice[]; title?: string }) {
  const data = useMemo(() => slices.filter((s) => Number.isFinite(s.percent)), [slices]);
  const [hover, setHover] = useState<number | null>(null);
  const n = data.length;
  if (n < 3) return null; // راداری با کمتر از سه محور معنا ندارد

  const outline = polyPoints(data.map((d) => d.percent));
  const autoTilt = !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

  return (
    <Box sx={{ width: "100%" }}>
      {title && (
        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: calmTokens.secondary.light, mb: 0.5 }}>
          {title}
        </Typography>
      )}
      <Box
        sx={{
          position: "relative", mx: "auto", maxWidth: 460,
          perspective: 950,
          "& svg": { width: "100%", height: "auto", display: "block" },
          "& .radar-3d:hover": { transform: "rotateX(18deg) rotateY(-14deg)" },
          "& .radar-3d": {
            transform: "rotateX(12deg) rotateY(-8deg)",
            transition: "transform .5s cubic-bezier(.16,1,.3,1)",
            animation: autoTilt ? "radar-float 9s ease-in-out infinite alternate" : "none",
            transformStyle: "preserve-3d",
          },
          "@keyframes radar-float": {
            "0%": { transform: "rotateX(12deg) rotateY(-8deg)" },
            "100%": { transform: "rotateX(18deg) rotateY(10deg)" },
          },
        }}
        role="img"
        aria-label={`نمودار راداری سه‌بعدی ${title || "پروفایل"}`}
      >
        <svg viewBox={`0 0 ${W} ${H}`} className="radar-3d">
          <defs>
            <linearGradient id="radar-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={alpha(calmTokens.secondary.light, 0.55)} />
              <stop offset="100%" stopColor={alpha(calmTokens.primary.light, 0.4)} />
            </linearGradient>
          </defs>
          {/* بدنهٔ پایه با سایهٔ عمق (حس ارتفاع صفحهٔ رادار) */}
          <ellipse cx={CX + 14} cy={CY + 18} rx={R} ry={R * 0.98} fill={alpha("#0F172A", 0.10)} />
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <polygon key={f} points={ringPath(n, f)} fill="none"
              stroke={f === 1 ? alpha(calmTokens.primary.dark, 0.5) : alpha("#64748B", 0.30)}
              strokeWidth={f === 1 ? 1.6 : 1} />
          ))}
          {/* محورها */}
          {data.map((_, i) => {
            const a = (Math.PI * 2 * i) / n - Math.PI / 2;
            return <line key={i} x1={CX} y1={CY} x2={CX + R * Math.cos(a)} y2={CY + R * Math.sin(a)}
              stroke={alpha("#64748B", 0.35)} strokeWidth={1} />;
          })}
          {/* ناحیهٔ نمرات */}
          <polygon points={outline} fill="url(#radar-fill)"
            stroke={calmTokens.secondary.light} strokeWidth={2.4}
            style={{ filter: "drop-shadow(0 6px 10px rgba(79,70,229,.35))" }} />
          {/* گره‌ها */}
          {data.map((d, i) => {
            const a = (Math.PI * 2 * i) / n - Math.PI / 2;
            const r = (Math.min(100, Math.max(0, d.percent)) / 100) * R;
            const x = CX + r * Math.cos(a), y = CY + r * Math.sin(a);
            return (
              <g key={d.title + i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
                <circle cx={x} cy={y} r={hover === i ? 9 : 6.5}
                  fill={levelColor(d.direction || "balanced", d.percent, d.color || undefined)}
                  stroke="#fff" strokeWidth={2}
                  style={{ transition: "r .15s ease", filter: "drop-shadow(0 3px 5px rgba(15,23,42,.35))" }} />
                {/* ناحیهٔ شفاف بزرگ برای هدف hover */}
                <circle cx={x} cy={y} r={22} fill="transparent" />
                <text
                  x={CX + (R + 26) * Math.cos(a)} y={CY + (R + 26) * Math.sin(a)}
                  textAnchor="middle" dominantBaseline="middle"
                  fontSize={hover === i ? 14 : 12.5} fontWeight={hover === i ? 800 : 600}
                  fill={hover === i ? calmTokens.primary.dark : "#475569"}
                >
                  {d.title.length > 14 ? d.title.slice(0, 13) + "…" : d.title}
                </text>
              </g>
            );
          })}
        </svg>
      </Box>
      {/* فهرست مقیاس‌ها با درصد و رنگ سطح */}
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, justifyContent: "center", mt: 1 }}>
        {data.map((d, i) => (
          <Tooltip key={d.title + i} title={d.levelLabel || ""}>
            <Box sx={{
              display: "inline-flex", alignItems: "center", gap: 0.75,
              px: 1.25, py: 0.4, borderRadius: 99, fontSize: 12, fontWeight: 600,
              border: "1px solid rgba(100,116,139,.25)",
              background: alpha("#ffffff", 0.75),
            }}>
              <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: levelColor(d.direction || "balanced", d.percent, d.color || undefined) }} />
              {d.title}
              <b>{Math.round(d.percent)}٪</b>
            </Box>
          </Tooltip>
        ))}
      </Box>
    </Box>
  );
}
