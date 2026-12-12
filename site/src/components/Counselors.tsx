import {
  Box, Button, Chip, CircularProgress, Container, IconButton, Paper,
  Stack, Tooltip, Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import { fetchPublicCounselors } from "../api";
import type { PublicCounselor } from "../api";
import { useI18n, useSiteTexts } from "../i18n";
import CounselorProfileCard, { counselorPhoto } from "./CounselorProfileCard";
import Reveal from "./Reveal";
import SectionTitle from "./SectionTitle";
import {
  IRAN_PROVINCE_CENTER, IRAN_PROVINCE_META, IRAN_PROVINCE_PATHS, IRAN_SEA_PATHS, IRAN_VIEWBOX,
} from "./iranMapData";

/* ------------------------------------------------------------------ */
/* کمکی‌ها                                                             */
/* ------------------------------------------------------------------ */

const PAGE_SIZE = 5;

function faNum(n: number | string): string {
  return Number(n).toLocaleString("fa-IR");
}

function Stars({ value, size = 14 }: { value: number | null; size?: number }) {
  const v = value ?? 0;
  return (
    <Stack direction="row" spacing={0.2} alignItems="center">
      {[1, 2, 3, 4, 5].map((i) => (
        <Box key={i} component="svg" viewBox="0 0 24 24" sx={{ width: size, height: size, display: "block" }} aria-hidden>
          <path
            d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z"
            fill={i <= Math.round(v) ? "#f0b429" : "#eadfe3"}
          />
        </Box>
      ))}
    </Stack>
  );
}

/** رنگ استان بر اساس تعداد مشاور (طیف رز) */
function mixRose(t: number): string {
  const a = [245, 206, 218];
  const b = [190, 24, 93];
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/* ------------------------------------------------------------------ */
/* کارت مشاور                                                          */
/* ------------------------------------------------------------------ */

function CounselorCard({ c }: { c: PublicCounselor }) {
  const { t } = useI18n();
  return (
    <CounselorProfileCard
      className="hover-lift"
      name={c.name}
      photoUrl={counselorPhoto(c)}
      avatarLetter={c.name.charAt(0)}
      subtitle={c.professional_title || undefined}
      chips={[
        ...(c.branch_name ? [`📍 ${c.branch_name}`] : c.province_name ? [`📍 کلینیک رز — ${c.province_name}`] : []),
      ]}
      ratingNode={
        <>
          <Stars value={c.rating_avg ?? null} />
          <Typography variant="caption" fontWeight={800}>
            {c.rating_avg ? faNum(c.rating_avg) : t("جدید")}
          </Typography>
          <Typography variant="caption" color="text.secondary" sx={{ fontSize: "0.68rem" }}>
            ({faNum(c.review_count)} {t("نظر")})
          </Typography>
        </>
      }
    >
      <Button
        component={RouterLink}
        to={`/specialist/${encodeURIComponent(c.id)}`}
        variant="contained"
        size="small"
        className="shine-btn"
        sx={{ borderRadius: 99, fontWeight: 800, px: 2.2, py: 0.45, fontSize: "0.75rem", width: "fit-content", mx: "auto" }}
      >
        {t("رزرو نوبت")}
      </Button>
    </CounselorProfileCard>
  );
}

/* ------------------------------------------------------------------ */
/* صفحه‌بندی فارسی                                                      */
/* ------------------------------------------------------------------ */

function FaPagination({ page, pages, onChange }: { page: number; pages: number; onChange: (p: number) => void }) {
  const { t } = useI18n();
  if (pages <= 1) return null;
  const nums: (number | "…")[] = [];
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 1) nums.push(i);
    else if (nums[nums.length - 1] !== "…") nums.push("…");
  }
  return (
    <Stack direction="row" spacing={0.6} alignItems="center" justifyContent="center" sx={{ mt: 3.5 }} className="fade-in">
      <IconButton
        size="small" aria-label={t("صفحه قبل")}
        disabled={page === 1}
        onClick={() => onChange(page - 1)}
        sx={{ border: "1px solid #f0d9df", "&:hover": { bgcolor: "#faf0f3" }, "&.Mui-disabled": { opacity: 0.35 } }}
      >
        ❮
      </IconButton>
      {nums.map((n, i) =>
        n === "…" ? (
          <Typography key={`e${i}`} variant="body2" color="text.secondary" px={0.4}>…</Typography>
        ) : (
          <Box
            key={n}
            component="button"
            onClick={() => onChange(n)}
            sx={{
              minWidth: 36, height: 36, borderRadius: "12px", cursor: "pointer",
              border: n === page ? "none" : "1px solid #f0d9df",
              background: n === page ? "linear-gradient(135deg,#BE185D,#831843)" : "#fff",
              color: n === page ? "#fff" : "text.primary",
              fontWeight: 800, fontSize: 14, fontFamily: "inherit",
              boxShadow: n === page ? "0 8px 18px rgba(190,24,93,.30)" : "none",
              transition: "all .2s ease",
              "&:hover": { borderColor: "primary.main", transform: "translateY(-2px)" },
            }}
          >
            {faNum(n)}
          </Box>
        ),
      )}
      <IconButton
        size="small" aria-label={t("صفحه بعد")}
        disabled={page === pages}
        onClick={() => onChange(page + 1)}
        sx={{ border: "1px solid #f0d9df", "&:hover": { bgcolor: "#faf0f3" }, "&.Mui-disabled": { opacity: 0.35 } }}
      >
        ❯
      </IconButton>
    </Stack>
  );
}

/* ------------------------------------------------------------------ */
/* بخش مشاوران — نقشهٔ تعاملی ایران + فهرست استان‌ها + ردیف ۵ ستونه کارت‌ها */
/* ------------------------------------------------------------------ */

const ALL = "all";

export default function Counselors() {
  const { t } = useI18n();
  const tx = useSiteTexts();
  const [items, setItems] = useState<PublicCounselor[] | null>(null);
  const [selected, setSelected] = useState<string>(ALL);
  const [hover, setHover] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetchPublicCounselors()
      .then((d) => setItems(d))
      .catch(() => setItems([]));
  }, []);

  const byProvince = useMemo(() => {
    const m = new Map<string, PublicCounselor[]>();
    for (const c of items ?? []) {
      const key = c.province_code || "none";
      if (!m.has(key)) m.set(key, []);
      m.get(key)!.push(c);
    }
    for (const list of m.values()) {
      list.sort((a, b) => (b.rating_avg ?? -1) - (a.rating_avg ?? -1) || b.review_count - a.review_count);
    }
    return m;
  }, [items]);

  const maxCount = useMemo(
    () => Math.max(1, ...[...byProvince.entries()].filter(([k]) => k !== "none").map(([, v]) => v.length)),
    [byProvince],
  );

  const filtered = useMemo(() => {
    if (!items) return [];
    if (selected === ALL) {
      return [...items].sort(
        (a, b) => (b.rating_avg ?? -1) - (a.rating_avg ?? -1) || b.review_count - a.review_count,
      );
    }
    return byProvince.get(selected) ?? [];
  }, [items, selected, byProvince]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  useEffect(() => setPage(1), [selected]);
  const pageItems = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const selectedName =
    selected === ALL
      ? t("همه استان‌ها")
      : selected === "none"
        ? t("سایر استان‌ها")
        : [...byProvince.values()].flat().find((c) => c.province_code === selected)?.province_name
          || Object.values(IRAN_PROVINCE_META).find((m) => m.code === selected)?.fa
          || t("استان انتخابی");

  const handleSelect = (code: string) => setSelected((s) => (s === code ? ALL : code));

  return (
    <Box sx={{ py: { xs: 5, md: 8 }, position: "relative", overflow: "hidden" }}>
      <Box className="decor-blob" sx={{ width: 380, height: 380, background: "rgba(208,107,128,.10)", top: 80, left: -140 }} />

      <Container id="counselors" maxWidth="xl" sx={{ px: { xs: 1.5, sm: 2.5, md: 4 } }}>
        <Reveal><SectionTitle label={t("تیم ما")} title={tx.texts.counselorsTitle} sub={tx.texts.counselorsSub} /></Reveal>

        {items === null && (
          <Stack alignItems="center" py={6}>
            <CircularProgress sx={{ color: "primary.main" }} />
          </Stack>
        )}

        {items !== null && items.length === 0 && (
          <Typography textAlign="center" color="text.secondary">
            {t("به‌زودی پروفایل مشاوران در این بخش نمایش داده می‌شود.")}
          </Typography>
        )}

        {items !== null && items.length > 0 && (
          <>
            {/* ---------------- باکس بالایی: نقشه ایران در چپ + عنوان و استان‌ها در راست ---------------- */}
            <Reveal>
              <Paper
                elevation={0}
                className="grad-border"
                sx={{
                  p: { xs: 2, md: 3 },
                  borderRadius: "28px",
                  background: "linear-gradient(135deg, #ffffff 0%, #fdf4f7 55%, #fff8f6 100%)",
                  border: "1.5px solid rgba(223, 102, 116, 0.25)",
                  boxShadow: "0 18px 42px -12px rgba(142, 31, 58, 0.14)",
                  mb: { xs: 3, md: 4 },
                }}
              >
                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: { xs: "minmax(0,1fr)", md: "minmax(0,490px) minmax(0,1fr)", lg: "minmax(0,560px) minmax(0,1fr)" },
                    gap: { xs: 2.5, md: 3.5 },
                    alignItems: "center",
                  }}
                >
                  {/* سمت چپ: نقشه ایران */}
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ mb: 0.8 }}>
                      <Stack direction="row" alignItems="center" spacing={0.8}>
                        <Box sx={{ fontSize: 19 }}>📍</Box>
                        <Typography fontWeight={800} sx={{ fontSize: 14.5, color: "#8E1F3A" }}>
                          {t("نقشهٔ مشاوران ایران")}
                        </Typography>
                      </Stack>
                      <Chip
                        size="small"
                        label={`${faNum(items.length)} ${t("مشاور")}`}
                        sx={{ background: "linear-gradient(135deg,#BE185D,#831843)", color: "#fff", fontWeight: 800, fontSize: 11.5 }}
                      />
                    </Stack>

                    <Box
                      component="svg"
                      viewBox={`0 0 ${IRAN_VIEWBOX.w} ${IRAN_VIEWBOX.h}`}
                      sx={{
                        width: "100%", maxHeight: { xs: 280, md: 390, lg: 430 }, height: "auto", display: "block",
                        "& .province": { cursor: "pointer", transition: "fill .25s ease, filter .25s ease" },
                        "& .province:hover": { filter: "brightness(1.08) drop-shadow(0 4px 10px rgba(124,39,64,.35))" },
                        "& .sea": { pointerEvents: "none" },
                      }}
                      role="group"
                      aria-label={t("نقشهٔ استان‌های ایران")}
                    >
                      {IRAN_SEA_PATHS.map((d, i) => (
                        <path key={`sea${i}`} className="sea" d={d} fill="#d8ecf4" />
                      ))}
                      {Object.entries(IRAN_PROVINCE_PATHS).map(([slug, d]) => {
                        const meta = IRAN_PROVINCE_META[slug];
                        const count = byProvince.get(meta.code)?.length ?? 0;
                        const isActive = selected === meta.code;
                        const isHover = hover === slug;
                        const shade = count === 0 ? 0 : 0.22 + 0.78 * (count / maxCount);
                        const fill = isActive ? "#831843" : count === 0 ? "#ece5e9" : mixRose(shade);
                        const center = IRAN_PROVINCE_CENTER[slug] ?? [600, 535];
                        return (
                          <Tooltip
                            key={slug}
                            title={
                              <Box sx={{ textAlign: "center", p: 0.3 }}>
                                <Typography sx={{ fontWeight: 800, fontSize: 13 }}>{meta.fa}</Typography>
                                <Typography sx={{ fontSize: 11.5, opacity: 0.9 }}>
                                  {count > 0 ? `${faNum(count)} ${t("مشاور")}` : t("فعلاً بدون مشاور")}
                                </Typography>
                              </Box>
                            }
                            arrow
                            placement="top"
                            enterTouchDelay={0}
                          >
                            <g className="province">
                              <path
                                d={d}
                                fill={fill}
                                stroke={isActive ? "#4d1223" : isHover ? "#831843" : "#c9a9b4"}
                                strokeWidth={isActive ? 2.6 : isHover ? 2 : 0.8}
                                onMouseEnter={() => setHover(slug)}
                                onMouseLeave={() => setHover((h) => (h === slug ? null : h))}
                                onClick={() => handleSelect(meta.code)}
                                style={{ filter: isActive ? "drop-shadow(0 0 14px rgba(190,24,93,.55))" : undefined }}
                              />
                              {count > 0 && (
                                <g
                                  onClick={() => handleSelect(meta.code)}
                                  onMouseEnter={() => setHover(slug)}
                                  onMouseLeave={() => setHover((h) => (h === slug ? null : h))}
                                  style={{ pointerEvents: "visiblePainted" }}
                                >
                                  <circle
                                    cx={center[0]} cy={center[1]}
                                    r={isActive || isHover ? 15 : 13}
                                    fill="#fff"
                                    stroke={isActive ? "#BE185D" : "#d9a9b6"}
                                    strokeWidth={isActive || isHover ? 2.4 : 1.4}
                                    style={{ transition: "r .2s ease" }}
                                  />
                                  <text
                                    x={center[0]} y={center[1] + 4.5}
                                    textAnchor="middle"
                                    fontSize={12.5}
                                    fontWeight={800}
                                    fill={isActive ? "#BE185D" : "#831843"}
                                    style={{ pointerEvents: "none", userSelect: "none" }}
                                  >
                                    {faNum(count)}
                                  </text>
                                </g>
                              )}
                            </g>
                          </Tooltip>
                        );
                      })}
                    </Box>

                    <Stack direction="row" alignItems="center" spacing={0.8} justifyContent="center" sx={{ mt: 0.5 }}>
                      <Typography variant="caption" color="text.secondary">{t("کم")}</Typography>
                      <Box sx={{ width: 90, height: 7, borderRadius: 99, background: `linear-gradient(90deg,${mixRose(0.22)},${mixRose(1)})` }} />
                      <Typography variant="caption" color="text.secondary">{t("زیاد")}</Typography>
                      <Box sx={{ width: 12, height: 12, borderRadius: "4px", bgcolor: "#ece5e9", border: "1px solid #d9c9d1", mx: 0.4 }} />
                      <Typography variant="caption" color="text.secondary">{t("بدون مشاور")}</Typography>
                    </Stack>
                  </Box>

                  {/* سمت راست: عنوان و فهرست چیپ‌های استان‌ها */}
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" alignItems="center" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
                      <Typography variant="h5" fontWeight={900} sx={{ color: "#8E1F3A", fontSize: { xs: "1.15rem", md: "1.4rem" } }}>
                        {t("نقشه مراکز مشاوره رز در سراسر کشور")}
                      </Typography>
                      {selected !== ALL && (
                        <Button
                          size="small"
                          onClick={() => setSelected(ALL)}
                          sx={{ borderRadius: 99, fontWeight: 700, color: "primary.main", border: "1px solid #f0d9df" }}
                        >
                          {t("نمایش همه")}
                        </Button>
                      )}
                    </Stack>

                    <Stack
                      direction="row"
                      spacing={0.8}
                      sx={{
                        flexWrap: "wrap",
                        rowGap: 0.9,
                        maxWidth: "100%",
                      }}
                    >
                      <Chip
                        label={t("همه")}
                        onClick={() => setSelected(ALL)}
                        sx={{
                          fontWeight: 800, cursor: "pointer", fontSize: 12.5,
                          background: selected === ALL ? "linear-gradient(135deg,#BE185D,#831843)" : "#fff",
                          color: selected === ALL ? "#fff" : "text.primary",
                          border: "1px solid #f0d9df",
                        }}
                      />
                      {[...byProvince.entries()]
                        .filter(([code]) => code !== "none")
                        .sort((a, b) => b[1].length - a[1].length)
                        .map(([code, list]) => {
                          const fa = list[0]?.province_name || Object.values(IRAN_PROVINCE_META).find((m) => m.code === code)?.fa || code;
                          const on = selected === code;
                          return (
                            <Chip
                              key={code}
                              label={`${fa} (${faNum(list.length)})`}
                              onClick={() => handleSelect(on ? ALL : code)}
                              sx={{
                                fontWeight: 700, cursor: "pointer", fontSize: 12.5,
                                background: on ? "linear-gradient(135deg,#BE185D,#831843)" : "#fff",
                                color: on ? "#fff" : "text.primary",
                                border: "1px solid #f0d9df",
                                "&:hover": { bgcolor: on ? undefined : "#faf0f3" },
                              }}
                            />
                          );
                        })}
                      {byProvince.has("none") && (
                        <Chip
                          label={`${t("سایر")} (${faNum(byProvince.get("none")!.length)})`}
                          onClick={() => setSelected(selected === "none" ? ALL : "none")}
                          sx={{
                            fontWeight: 700, cursor: "pointer", fontSize: 12.5,
                            background: selected === "none" ? "linear-gradient(135deg,#BE185D,#831843)" : "#fff",
                            color: selected === "none" ? "#fff" : "text.primary",
                            border: "1px solid #f0d9df",
                          }}
                        />
                      )}
                    </Stack>

                    <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1.5 }}>
                      {selectedName} — {faNum(filtered.length)} {t("مشاور")} ({t("صفحهٔ")} {faNum(page)} {t("از")} {faNum(pages)})
                    </Typography>
                  </Box>
                </Box>
              </Paper>
            </Reveal>

            {/* ---------------- ردیف ۵ ستونه کارت‌های مشاور (واکنش‌گرا در موبایل و تبلت) ---------------- */}
            {pageItems.length === 0 ? (
              <Paper
                elevation={0}
                sx={{ p: 5, textAlign: "center", border: "1.5px dashed #e8ccd4", borderRadius: "20px", bgcolor: "#fdf8fa" }}
              >
                <Box sx={{ fontSize: 42, mb: 1 }}>🌿</Box>
                <Typography fontWeight={700} color="text.secondary">
                  {t("هنوز مشاوری در")} «{selectedName}» {t("ثبت نشده است")}
                </Typography>
              </Paper>
            ) : (
              <Box
                key={`${selected}-${page}`}
                className="stagger-grid"
                sx={{
                  display: "grid",
                  gridTemplateColumns: {
                    xs: "1fr",
                    sm: "repeat(2, minmax(0, 1fr))",
                    md: "repeat(3, minmax(0, 1fr))",
                    lg: "repeat(5, minmax(0, 1fr))",
                  },
                  gap: { xs: 2, sm: 2, md: 2.2 },
                  alignItems: "stretch",
                }}
              >
                {pageItems.map((c) => (
                  <CounselorCard key={c.id} c={c} />
                ))}
              </Box>
            )}

            <FaPagination page={page} pages={pages} onChange={setPage} />
          </>
        )}
      </Container>
    </Box>
  );
}

