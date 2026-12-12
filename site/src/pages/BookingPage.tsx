import {
  Box, Button, Chip, CircularProgress, Container,
  FormControl, InputLabel, MenuItem, Paper, Select, Stack, Typography,
} from "@mui/material";
import { useI18n } from "../i18n";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { fetchPublicCounselors } from "../api";
import type { PublicCounselor } from "../api";
import { applySeo } from "../seo";
import CounselorProfileCard, { counselorPhoto } from "../components/CounselorProfileCard";
import Header from "../components/Header";
import Footer from "../components/Footer";

function faNum(n: number | string): string {
  return Number(n).toLocaleString("fa-IR");
}

function Stars({ value, size = 16 }: { value: number | null; size?: number }) {
  const { t } = useI18n();
  const v = value ?? 0;
  return (
    <Stack direction="row" spacing={0.25} alignItems="center" aria-label={`${t("امتیاز")} ${faNum(v)} ${t("از")} ۵`}>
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

export default function BookingPage() {
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [counselors, setCounselors] = useState<PublicCounselor[] | null>(null);
  const [province, setProvince] = useState<string>("");

  useEffect(() => {
    fetchPublicCounselors()
      .then((list) => {
        setCounselors(list);
        const wanted = searchParams.get("counselor");
        if (wanted) navigate(`/specialist/${encodeURIComponent(wanted)}`, { replace: true });
      })
      .catch(() => setCounselors([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    applySeo({
      title: t("رزرو نوبت آنلاین مشاوره و روان‌درمانی | رز دکتر"),
      description:
        t("فهرست متخصصان قابل رزرو رز دکتر بر اساس استان؛ نوبت روان‌درمانی و مشاوره فردی را آنلاین رزرو کنید."),
      path: "/booking",
    });
  }, []);

  const provinces = useMemo(() => {
    const names = new Set<string>();
    for (const c of counselors ?? []) if (c.province_name) names.add(c.province_name);
    return Array.from(names).sort((a, b) => a.localeCompare(b, "fa"));
  }, [counselors]);

  const visibleCounselors = useMemo(
    () => (province ? (counselors ?? []).filter((c) => c.province_name === province) : (counselors ?? [])),
    [counselors, province],
  );

  return (
    <Box sx={{ bgcolor: "#FFF9FA", minHeight: "100vh" }}>
      <Header />
      <Box
        sx={{
          background:
            "radial-gradient(circle at 15% 10%, rgba(223,102,116,0.14) 0%, transparent 45%), radial-gradient(circle at 85% 20%, rgba(142,31,58,0.10) 0%, transparent 45%), linear-gradient(180deg,#FDF2F5 0%,#FFFFFF 100%)",
          pb: 7,
        }}
      >
        <Container maxWidth="lg" sx={{ pt: { xs: 3.5, md: 5 }, pb: 2, minHeight: "60vh" }}>
          <Paper
            elevation={0}
            sx={{
              p: { xs: 2.5, md: 4 },
              mb: { xs: 3, md: 4 },
              borderRadius: "28px",
              background: "linear-gradient(135deg, rgba(255,255,255,0.95) 0%, rgba(253,236,241,0.92) 100%)",
              border: "1.5px solid rgba(223,102,116,0.24)",
              boxShadow: "0 20px 44px -14px rgba(142,31,58,0.14)",
              textAlign: "center",
            }}
          >
            <Chip
              label={t("رزرو آنلاین و مطمئن نوبت")}
              sx={{
                mb: 1.5,
                bgcolor: "#FDECEF",
                color: "#8E1F3A",
                fontWeight: 800,
                border: "1px solid rgba(223,102,116,0.32)",
              }}
            />
            <Typography
              variant="h4"
              fontWeight={900}
              sx={{ color: "#8E1F3A", fontSize: { xs: "1.5rem", sm: "1.9rem", md: "2.15rem" }, mb: 1 }}
            >
              {t("رزرو نوبت مشاوره")}
            </Typography>
            <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 680, mx: "auto", lineHeight: 1.9 }}>
              {t("متخصص دلخواه خود را انتخاب کنید؛ در پروفایل او، روز و ساعت و خدمت را انتخاب و آنلاین پرداخت کنید.")}
            </Typography>
          </Paper>

          <Paper
            elevation={0}
            sx={{
              p: { xs: 1.8, md: 2.2 },
              mb: 3.5,
              borderRadius: "20px",
              bgcolor: "rgba(255,255,255,0.9)",
              border: "1px solid rgba(223,102,116,0.22)",
              boxShadow: "0 10px 26px -12px rgba(142,31,58,0.10)",
            }}
          >
            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1.5}
              alignItems={{ sm: "center" }}
              justifyContent="space-between"
            >
              <FormControl size="small" sx={{ minWidth: { xs: "100%", sm: 260 } }}>
                <InputLabel>{t("فیلتر استان")}</InputLabel>
                <Select
                  value={province}
                  label={t("فیلتر استان")}
                  onChange={(e) => setProvince(e.target.value)}
                  sx={{ borderRadius: "12px", bgcolor: "#fff", fontWeight: 700 }}
                >
                  <MenuItem value="">{t("همهٔ استان‌ها")}</MenuItem>
                  {provinces.map((p) => (
                    <MenuItem key={p} value={p}>{p}</MenuItem>
                  ))}
                </Select>
              </FormControl>

              <Chip
                label={counselors === null ? "…" : `${faNum(visibleCounselors.length)} ${t("مشاور قابل رزرو")}`}
                sx={{
                  bgcolor: "#8E1F3A",
                  color: "#fff",
                  fontWeight: 800,
                  px: 1,
                  py: 2,
                  borderRadius: "12px",
                }}
              />
            </Stack>
          </Paper>

          {counselors === null && (
            <Stack alignItems="center" py={6} role="status" aria-label={t("در حال بارگذاری مشاوران")}>
              <CircularProgress sx={{ color: "primary.main" }} />
            </Stack>
          )}

          {counselors !== null && visibleCounselors.length === 0 && (
            <Typography textAlign="center" color="text.secondary" py={3}>
              {t("در حال حاضر مشاوری برای رزرو در این استان موجود نیست.")}
            </Typography>
          )}

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", md: "repeat(3,1fr)" },
              gap: { xs: 2.2, md: 2.8 },
            }}
          >
            {visibleCounselors.map((c) => (
              <CounselorProfileCard
                key={c.id}
                className="hover-lift"
                name={c.name}
                photoUrl={counselorPhoto(c)}
                avatarLetter={c.name.charAt(0)}
                subtitle={c.professional_title || undefined}
                chips={[
                  ...(c.degree ? [c.degree] : []),
                  ...(c.specialty ? [c.specialty] : []),
                  ...(c.province_name ? [`${t("رز")} — ${c.province_name}`] : []),
                ]}
                ratingNode={
                  <>
                    <Stars value={c.rating_avg ?? null} />
                    <Typography variant="body2" fontWeight={800} color="text.primary">
                      {c.rating_avg ? faNum(c.rating_avg) : t("جدید")}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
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
                  sx={{
                    borderRadius: 99,
                    fontWeight: 800,
                    px: 3,
                    py: 0.65,
                    width: "fit-content",
                    mx: "auto",
                    background: "linear-gradient(135deg,#8E1F3A 0%,#C8445B 100%)",
                    boxShadow: "0 8px 18px -6px rgba(142,31,58,0.45)",
                  }}
                >
                  {t("رزرو نوبت")}
                </Button>
              </CounselorProfileCard>
            ))}
          </Box>
        </Container>
      </Box>
      <Footer />
    </Box>
  );
}
