// فاز ۱۲۳ — نمودار مسیر گره‌ای سه‌بعدی روند جلسات معرفی‌نامهٔ سازمانی (بند ۳.۲ سند):
// گره سبز درخشان = جلسه انجام‌شده (تاریخ + نوع خدمت)، گره آبی پالس‌دار = جلسهٔ جاری،
// گره شفاف مسی (Wireframe) = سهمیهٔ باقی‌مانده. CSS-3D بدون WebGL (بند ۶ سند).
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";
import { alpha } from "@mui/material/styles";
import { calmTokens } from "../../theme";
import { formatJalali } from "../../utils/jalali";
import type { OrgVoucher, VoucherRowItem } from "../../api/orgReferrals";

const KIND_LABEL: Record<string, string> = {
  counseling: "جلسه مشاوره",
  psych_test: "آزمون",
};

interface Node {
  no: number;
  state: "done" | "current" | "remaining";
  label: string;
  hint: string;
}

function buildNodes(v: OrgVoucher): Node[] {
  const rows: VoucherRowItem[] = [...(v.rows || [])]
    .filter((r) => r.service_kind === "counseling")
    .sort((a, b) => a.row_number - b.row_number);
  const nodes: Node[] = [];
  for (let i = 0; i < v.max_sessions; i++) {
    const r = rows[i];
    if (r) {
      nodes.push({
        no: i + 1, state: "done",
        label: `جلسه ${i + 1}`,
        hint: `${KIND_LABEL[r.service_kind] || "خدمت"} • ${formatJalali(r.service_date)}`,
      });
    } else if (i === rows.length && v.status === "active") {
      nodes.push({ no: i + 1, state: "current", label: `جلسه ${i + 1}`, hint: "رزرو کنید" });
    } else {
      nodes.push({ no: i + 1, state: "remaining", label: `جلسه ${i + 1}`, hint: "سهمیهٔ باقی‌مانده" });
    }
  }
  return nodes;
}

export default function OrgVoucher3DFlow({ voucher }: { voucher: OrgVoucher }) {
  const nodes = buildNodes(voucher);
  const doneCount = nodes.filter((n) => n.state === "done").length;

  return (
    <Box sx={{ width: "100%" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1, flexWrap: "wrap" }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: calmTokens.primary.dark }}>
          مسیر جلسات معرفی‌نامه
        </Typography>
        <Chip size="small" variant="outlined"
          label={`${doneCount.toLocaleString("fa-IR")} از ${voucher.max_sessions.toLocaleString("fa-IR")} جلسه`} />
        {/* سهمیهٔ آزمون */}
        <Chip size="small" color="secondary" variant="outlined"
          label={`آزمون: ${voucher.used_tests.toLocaleString("fa-IR")} از ${voucher.max_tests.toLocaleString("fa-IR")}`} />
      </Box>
      <Box sx={{
        overflowX: "auto", pb: 1,
        perspective: 800,
        "&::-webkit-scrollbar": { height: 6 },
        "&::-webkit-scrollbar-thumb": { background: alpha("#64748B", 0.3), borderRadius: 3 },
      }}>
        {/* مسیر از راست به چپ (RTL) — با پرسپکتیو ملایم */}
        <Box sx={{
          display: "flex", alignItems: "flex-start", gap: 1.25, minWidth: "max-content",
          py: 1, transform: "rotateX(14deg)", transformStyle: "preserve-3d",
        }}>
          {nodes.map((nd, i) => (
            <Box key={nd.no} sx={{ display: "flex", alignItems: "flex-start", flexShrink: 0 }}>
              <Box sx={{ textAlign: "center", width: 74, transformStyle: "preserve-3d" }}>
                <Box
                  sx={{
                    mx: "auto", width: 52, height: 52, borderRadius: "50%",
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontWeight: 800, fontSize: 16,
                    ...(nd.state === "done" ? {
                      color: "#fff",
                      background: `radial-gradient(circle at 32% 28%, ${alpha("#ffffff", 0.5)} 0%, ${calmTokens.primary.light} 45%, ${calmTokens.primary.dark} 100%)`,
                      boxShadow: `0 0 14px 2px ${alpha(calmTokens.primary.light, 0.55)}, 0 10px 18px -8px ${alpha("#0F172A", 0.5)}`,
                      transform: "translateZ(18px)",
                    } : nd.state === "current" ? {
                      color: "#fff",
                      background: calmTokens.secondary.light,
                      transform: "translateZ(14px)",
                      animation: "ovf-pulse 1.9s ease-out infinite",
                    } : {
                      color: "text.secondary",
                      background: "transparent",
                      border: "2px dashed #94A3B8",
                      transform: "translateZ(6px)",
                    }),
                  }}
                >
                  {nd.no.toLocaleString("fa-IR")}
                </Box>
                <Typography sx={{ fontSize: 11, fontWeight: 700, mt: 0.75 }}>{nd.label}</Typography>
                <Typography sx={{ fontSize: 9.5, color: "text.secondary", lineHeight: 1.5 }}>
                  {nd.hint}
                </Typography>
              </Box>
              {i < nodes.length - 1 && (
                <Box aria-hidden sx={{
                  width: 34, height: 3, borderRadius: 3, mt: "25px",
                  ...(nd.state === "done" ? {
                    background: `linear-gradient(90deg, ${calmTokens.primary.dark}, ${calmTokens.primary.light})`,
                    boxShadow: `0 0 6px ${alpha(calmTokens.primary.light, 0.7)}`,
                    transform: "translateZ(10px)",
                  } : {
                    background: alpha("#94A3B8", 0.45),
                  }),
                }} />
              )}
            </Box>
          ))}
        </Box>
      </Box>
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center" }}>
        <LegendDot color={calmTokens.primary.light} glow label="انجام‌شده" />
        <LegendDot color={calmTokens.secondary.light} pulse label="جلسهٔ جاری" />
        <LegendDot wireframe label="باقی‌مانده" />
      </Box>
      <style>{`
        @keyframes ovf-pulse {
          0%   { box-shadow: 0 0 0 0 ${alpha("#818CF8", 0.5)}; }
          70%  { box-shadow: 0 0 0 14px ${alpha("#818CF8", 0)}; }
          100% { box-shadow: 0 0 0 0 ${alpha("#818CF8", 0)}; }
        }
      `}</style>
    </Box>
  );
}

function LegendDot({ color, glow, pulse, wireframe, label }: {
  color?: string; glow?: boolean; pulse?: boolean; wireframe?: boolean; label: string;
}) {
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 11.5, color: "text.secondary" }}>
      <Box sx={{
        width: 12, height: 12, borderRadius: "50%",
        ...(wireframe ? { border: "1.5px dashed #94A3B8" } : { bgcolor: color }),
        ...(glow && color ? { boxShadow: `0 0 6px 1px ${alpha(color, 0.8)}` } : {}),
        ...(pulse && color ? { animation: "ovf-pulse 1.9s ease-out infinite" } : {}),
      }} />
      {label}
    </Box>
  );
}
