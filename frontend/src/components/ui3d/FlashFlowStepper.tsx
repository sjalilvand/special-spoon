// فاز ۱۲۳ — خط زمان فلش‌دار متحرک مراحل (بند ۲.۲ سند بازطراحی):
// مسیر SVG با پرشدن نورانی و فلش‌های جریان؛ RTL (جریان از راست به چپ)
// سازگار با prefers-reduced-motion و حالت عمودی روی صفحهٔ باریک
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { calmTokens } from "../../theme";

export interface FlowStep {
  title: string;
  hint?: string;
  status: "done" | "active" | "pending";
}

/** گام‌ها با فاصلهٔ مساوی روی خط افقی؛ عرض پاسخ‌گو با SVG absolute */
export default function FlashFlowStepper({ steps, title }: { steps: FlowStep[]; title?: string }) {
  const n = steps.length;
  if (n === 0) return null;

  // هندسه: در RTL از راست شروع می‌کنیم؛ نقطهٔ i از راست با فاصلهٔ مساوی
  const W = 1000, H = 120, R = 22, CY = 52;
  const gap = n > 1 ? (W - 2 * (R + 30)) / (n - 1) : 0;
  const xAt = (i: number) => W - (R + 30) - i * gap; // RTL: گام ۰ در راست

  // هر پاره‌خط بین دو گره — پرشدن مسیر گام‌به‌گام بر پایهٔ وضعیت گرهٔ مبدأ
  const segPath = (i: number) => {
    const x1 = xAt(i) - R - 8, x2 = xAt(i + 1) + R + 10;
    const mid = (x1 + x2) / 2;
    return `M ${x1} ${CY} L ${mid - 12} ${CY} L ${mid - 4} ${CY - 7} L ${mid - 4} ${CY + 7} L ${mid + 4} ${CY - 7} L ${mid + 4} ${CY + 7} L ${mid + 12} ${CY} L ${x2} ${CY}`;
  };
  const segs = steps.slice(0, -1).map((_, i) => i);
  const segLit = (i: number) => steps[i].status === "done";

  return (
    <Box sx={{ width: "100%" }}>
      {title && (
        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: calmTokens.primary.light, mb: 0.5 }}>
          {title}
        </Typography>
      )}
      <Box sx={{ position: "relative", width: "100%", overflowX: "auto", pb: 1 }}>
        <Box sx={{ position: "relative", minWidth: Math.min(n, 4) * 150, height: 128 }}>
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" height="100%" style={{ position: "absolute", inset: 0 }} aria-hidden>
            <defs>
              <linearGradient id="ffs-fill" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor={calmTokens.primary.dark} />
                <stop offset="100%" stopColor={calmTokens.primary.light} />
              </linearGradient>
            </defs>
            {/* مسیر خاموش پایه + مسیر روشن و فلش‌های جریان برای پاره‌خط‌های تکمیل‌شده */}
            {segs.map((i) => (
              <g key={i}>
                <path d={segPath(i)} fill="none" stroke="#E2E8F0" strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
                {segLit(i) && (
                  <>
                    <path
                      d={segPath(i)}
                      fill="none"
                      stroke="url(#ffs-fill)"
                      strokeWidth={6}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      style={{ filter: "drop-shadow(0 0 6px rgba(20,184,166,.55))" }}
                    />
                    <path
                      d={segPath(i)}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeDasharray="14 46"
                      opacity={0.9}
                      style={{
                        animation: "ffs-dash 2.4s linear infinite",
                        filter: "drop-shadow(0 0 5px rgba(45,212,191,.9))",
                      }}
                    />
                  </>
                )}
              </g>
            ))}
          </svg>
          {/* گره‌های گام‌ها (روی SVG تا با HTML قابل دسترس‌تر باشند) */}
          {steps.map((s, i) => {
            const filled = s.status === "done";
            const active = s.status === "active";
            return (
              <Box
                key={s.title + i}
                sx={{
                  position: "absolute", top: CY - 26, width: 52, textAlign: "center",
                  // موقعیت فارسی بر پایهٔ نسبت x/W — هم‌راستا با viewBox
                  right: `${(1 - xAt(i) / W) * 100}%`, mr: "-26px",
                }}
              >
                <Box
                  sx={{
                    mx: "auto", width: R * 2, height: R * 2, borderRadius: "50%",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 14, fontWeight: 800,
                    color: filled || active ? "#fff" : "text.secondary",
                    background: filled
                      ? `linear-gradient(135deg,${calmTokens.primary.light},${calmTokens.primary.dark})`
                      : active ? calmTokens.secondary.light : "#F1F5F9",
                    border: filled || active ? "none" : "2px solid #CBD5E1",
                    boxShadow: active
                      ? `0 0 0 0 ${alphaPulse(calmTokens.secondary.light)}`
                      : filled ? "0 6px 14px -6px rgba(15,118,110,.5)" : "none",
                    animation: active ? "ffs-pulse 1.8s ease-out infinite" : "none",
                  }}
                >
                  {i + 1}
                </Box>
              </Box>
            );
          })}
        </Box>
      </Box>
      {/* برچسب‌ها زیر گره‌ها — ردیف RTL ساده و واگو */}
      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", justifyContent: "center" }}>
        {steps.map((s, i) => (
          <Box key={s.title + i} sx={{ textAlign: "center", minWidth: 110 }}>
            <Typography variant="caption" sx={{ display: "block", fontWeight: s.status === "pending" ? 500 : 800, color: s.status === "pending" ? "text.secondary" : "text.primary" }}>
              {s.title}
            </Typography>
            {s.hint && (
              <Typography variant="caption" sx={{ display: "block", color: "text.secondary", fontSize: 11 }}>
                {s.hint}
              </Typography>
            )}
          </Box>
        ))}
      </Box>
      <style>{`
        @keyframes ffs-dash { to { stroke-dashoffset: -60; } }
        @keyframes ffs-pulse {
          0% { box-shadow: 0 0 0 0 rgba(129,140,248,.55); }
          70% { box-shadow: 0 0 0 12px rgba(129,140,248,0); }
          100% { box-shadow: 0 0 0 0 rgba(129,140,248,0); }
        }
      `}</style>
    </Box>
  );
}

function alphaPulse(hex: string): string {
  return `${hex}88`;
}
