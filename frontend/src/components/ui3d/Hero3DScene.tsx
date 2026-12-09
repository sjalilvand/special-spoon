// فاز ۱۲۳ — صحنهٔ خوش‌آمد سه‌بعدی صفحهٔ ورود (بند ۲.۱ سند بازطراحی):
// گل رز هندسی در حال شکوفایی + کره‌های نورانی شناور با پارالاکس نشانگر
// پیاده‌سازی «2.5D CSS Perspective» مطابق بند ۶ سند (رندر تطبیقی) — بدون WebGL سنگین،
// سبک برای موبایل و با احترام به prefers-reduced-motion
import { useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import { alpha } from "@mui/material/styles";
import { calmTokens } from "../../theme";

const reduced =
  typeof window !== "undefined" &&
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** لایه‌های صحنه: ۶ کره با عمق متفاوت — پارالاکس با حرکت نشانگر */
const ORBS = [
  { size: 210, depth: 26, top: "12%", right: "16%", c: calmTokens.primary.light, op: 0.34 },
  { size: 120, depth: 44, top: "58%", right: "30%", c: calmTokens.secondary.light, op: 0.3 },
  { size: 90, depth: 18, top: "26%", right: "62%", c: "#FDE68A", op: 0.32 },
  { size: 150, depth: 36, top: "66%", right: "70%", c: calmTokens.primary.light, op: 0.22 },
  { size: 64, depth: 58, top: "8%", right: "42%", c: calmTokens.secondary.light, op: 0.26 },
  { size: 46, depth: 12, top: "48%", right: "10%", c: "#FCA5A5", op: 0.28 },
];

/** گل رز هندسی: ۷ گلبرگ بیضی چرخیده حول مرکز، در حال شکوفایی تدریجی */
function GeometricRose() {
  return (
    <Box
      aria-hidden
      className="hero3d-rose"
      sx={{
        position: "absolute", top: "50%", right: "50%", width: 240, height: 240,
        transformStyle: "preserve-3d",
        transform: "translate(50%, -50%)",
        filter: "drop-shadow(0 18px 30px rgba(15,118,110,.25))",
      }}
    >
      {[0, 1, 2, 3, 4, 5, 6].map((k) => (
        <Box
          key={k}
          className="hero3d-petal"
          sx={{
            position: "absolute", left: "50%", top: "50%",
            width: 210 - k * 22, height: 118 - k * 10,
            ml: `${-(210 - k * 22) / 2}px`, mt: `${-(118 - k * 10) / 2}px`,
            borderRadius: "52% 48% 55% 45% / 62% 60% 40% 38%",
            border: `2px solid ${alpha(k % 2 ? calmTokens.secondary.light : calmTokens.primary.light, 0.75 - k * 0.07)}`,
            background: `linear-gradient(135deg, ${alpha(k % 2 ? calmTokens.secondary.light : calmTokens.primary.light, 0.10)} 0%, transparent 75%)`,
            transform: `rotate(${k * (360 / 7) + 14}deg) translateZ(${k * 6}px) scale(${0.46 + k * 0.085})`,
            transformOrigin: "50% 50%",
          }}
        />
      ))}
      {/* هستهٔ نورانی */}
      <Box
        sx={{
          position: "absolute", left: "50%", top: "50%", width: 26, height: 26, ml: -13, mt: -13,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${alpha("#FDE68A", 0.95)} 0%, ${alpha(calmTokens.primary.light, 0.65)} 60%, transparent 100%)`,
          filter: "blur(1px)",
          animation: reduced ? "none" : "hero3d-glow 3.6s ease-in-out infinite",
        }}
      />
    </Box>
  );
}

export default function Hero3DScene() {
  const sceneRef = useRef<HTMLDivElement | null>(null);

  // پارالاکس نشانگر — روی لمس غیرفعال است و به انیمیشن پایه برمی‌گردد
  useEffect(() => {
    if (reduced) return;
    const el = sceneRef.current;
    if (!el) return;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty("--px", `${px.toFixed(3)}`);
      el.style.setProperty("--py", `${py.toFixed(3)}`);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <Box
      ref={sceneRef}
      aria-hidden
      className="hero3d-scene"
      sx={{
        position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none",
        perspective: "1000px",
        background: `radial-gradient(120% 90% at 80% 10%, ${alpha(calmTokens.primary.light, 0.10)} 0%, transparent 55%),
                     radial-gradient(90% 80% at 15% 90%, ${alpha(calmTokens.secondary.light, 0.10)} 0%, transparent 60%)`,
        "--px": "0", "--py": "0",
      }}
    >
      <GeometricRose />
      {ORBS.map((o, i) => (
        <Box
          key={i}
          className="hero3d-orb"
          sx={{
            position: "absolute",
            top: o.top, right: o.right, width: o.size, height: o.size,
            borderRadius: "50%",
            background: `radial-gradient(circle at 32% 28%, ${alpha("#ffffff", 0.85)} 0%, ${alpha(o.c, o.op)} 38%, ${alpha(o.c, o.op * 0.35)} 70%, transparent 100%)`,
            filter: "blur(0.5px)",
            transform: `translateZ(${o.depth}px)`,
            transformStyle: "preserve-3d",
            animationDelay: `${i * 0.9}s`,
          }}
        />
      ))}
      <style>{`
        @media (prefers-reduced-motion: no-preference) {
          .hero3d-rose { animation: hero3d-bloom 9s ease-in-out infinite alternate; }
          .hero3d-petal { animation: hero3d-petal-breathe 6s ease-in-out infinite alternate; }
          .hero3d-orb { animation: hero3d-float ${"var(--dur, 7s)"} ease-in-out infinite alternate; }
        }
        @keyframes hero3d-bloom {
          0%   { transform: translate(50%, -50%) rotateX(calc(14deg + var(--py, 0) * 12deg)) rotateY(calc(-10deg + var(--px, 0) * 14deg)) rotateZ(0deg) scale(1); }
          100% { transform: translate(50%, -50%) rotateX(calc(10deg + var(--py, 0) * 16deg)) rotateY(calc(8deg + var(--px, 0) * 18deg)) rotateZ(18deg) scale(1.07); }
        }
        @keyframes hero3d-petal-breathe {
          0% { opacity: .82; } 100% { opacity: 1; }
        }
        @keyframes hero3d-float {
          0%   { translate: calc(var(--px, 0) * 10px) calc(var(--py, 0) * 8px); }
          100% { translate: calc(var(--px, 0) * -8px) calc(-10px + var(--py, 0) * -6px); }
        }
        @keyframes hero3d-glow {
          0%, 100% { opacity: .75; } 50% { opacity: 1; }
        }
      `}</style>
    </Box>
  );
}
