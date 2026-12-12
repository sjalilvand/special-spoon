// فاز ۶۹ - صفحهٔ رزرو: فهرست متخصصان (الگوی اسنپ‌داکتر)
//
// پیش‌تر این صفحه یک ویزارد ۳ مرحله‌ای داخل خودش بود؛ با اضافه‌شدن پروفایل
// متخصص (/specialist/:id) و پرداخت آنلاین، این صفحه حالا «فهرست انتخاب
// مشاور» است: کارت هر مشاور با عکس، عنوان تخصص، امتیاز ستاره‌دار و تعداد
// نظرات نمایش داده می‌شود و با کلیک، پروفایل کامل (تقویم نوبت + پرداخت +
// نظرات) باز می‌شود. لینک‌های قدیمی /booking?counselor=<id> به پروفایل
// منتقل می‌شوند (سازگاری با کارت‌های کلینیک و لینک‌های پخش‌شده).
import {
  Box, Button, CircularProgress, Container,
  FormControl, InputLabel, MenuItem, Select, Stack, Typography,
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
  // فاز ۶۷: فیلتر استان روی فهرست مشاوران قابل رزرو
  const [province, setProvince] = useState<string>("");

  useEffect(() => {
    fetchPublicCounselors()
      .then((list) => {
        setCounselors(list);
        // سازگاری با لینک‌های قدیمی: /booking?counselor=<id> → پروفایل متخصص
        const wanted = searchParams.get("counselor");
        if (wanted) navigate(`/specialist/${encodeURIComponent(wanted)}`, { replace: true });
      })
      .catch(() => setCounselors([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // فاز ۱۰۱ — سئو: صفحهٔ فهرست متخصصان و رزرو نوبت (بند WEB-04)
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
    <Box>
      <Header />
      <Box sx={{ background: "linear-gradient(180deg,#fdf3f5 0%,#ffffff 100%)", pb: 6 }}>
        <Container sx={{ py: { xs: 4, md: 6 }, minHeight: "60vh" }}>
          <Typography variant="h4" fontWeight={800} color="primary.main" textAlign="center">
            {t("رزرو نوبت مشاوره")}
          </Typography>
          <Typography variant="body1" color="text.secondary" textAlign="center" mb={{ xs: 3, md: 4 }}>
            {t("متخصص دلخواه خود را انتخاب کنید؛ در پروفایل او، روز و ساعت و خدمت را انتخاب و آنلاین پرداخت کنید.")}
          </Typography>

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} sx={{ mb: 3 }}>
            <FormControl size="small" sx={{ minWidth: 240 }}>
              <InputLabel>{t("فیلتر استان")}</InputLabel>
              <Select value={province} label={t("فیلتر استان")} onChange={(e) => setProvince(e.target.value)}>
                <MenuItem value="">{t("همهٔ استان‌ها")}</MenuItem>
                {provinces.map((p) => (
                  <MenuItem key={p} value={p}>{p}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Typography variant="body2" color="text.secondary">
              {counselors === null ? "…" : `${faNum(visibleCounselors.length)} ${t("مشاور قابل رزرو")}`}
            </Typography>
          </Stack>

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
              gap: { xs: 2, md: 2.5 },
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
                  // فاز ۱۳۰ — مدرک تحصیلی مشاور در کارت صفحهٔ رزرو نوبت
                  ...(c.degree ? [c.degree] : []),
                  ...(c.specialty ? [c.specialty] : []),
                  ...(c.province_name ? [`${t("رز")} — ${c.province_name}`] : []),
                ]}
                ratingNode={
                  <>
                    <Stars value={c.rating_avg ?? null} />
                    <Typography variant="body2" fontWeight={700} color="text.primary">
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
                  sx={{ borderRadius: 99, fontWeight: 800, px: 3, width: "fit-content", mx: "auto" }}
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
