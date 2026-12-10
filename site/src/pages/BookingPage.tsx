import {
  Avatar, Box, Button, Card, CardContent, Chip, CircularProgress, Container,
  FormControl, InputLabel, MenuItem, Select, Stack, Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router-dom";
import { fetchPublicCounselors } from "../api";
import type { PublicCounselor } from "../api";
import { applySeo } from "../seo";
import Header from "../components/Header";
import Footer from "../components/Footer";

function faNum(n: number | string): string {
  return Number(n).toLocaleString("fa-IR");
}

function Stars({ value, size = 17 }: { value: number | null; size?: number }) {
  const v = value ?? 0;
  return (
    <Stack direction="row" spacing={0.25} alignItems="center" aria-label={`امتیاز ${faNum(v)} از ۵`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Box key={i} component="svg" viewBox="0 0 24 24" sx={{ width: size, height: size, display: "block" }} aria-hidden>
          <path
            d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z"
            fill={i <= Math.round(v) ? "#f59e0b" : "#e6d8de"}
          />
        </Box>
      ))}
    </Stack>
  );
}

export default function BookingPage() {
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
  }, []);

  useEffect(() => {
    applySeo({
      title: "رزرو نوبت آنلاین مشاوره و روان‌درمانی | مرکز مشاوره رز",
      description:
        "فهرست متخصصان قابل رزرو مرکز مشاوره رز بر اساس استان؛ نوبت روان‌درمانی و مشاوره فردی را آنلاین رزرو کنید.",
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
      <Box
        sx={{
          background:
            "radial-gradient(circle at 12% 8%, rgba(223,102,116,0.14) 0%, transparent 40%), radial-gradient(circle at 88% 22%, rgba(246,195,172,0.28) 0%, transparent 45%), linear-gradient(180deg, #FFF6F8 0%, #FDF8F9 100%)",
          pb: 8,
        }}
      >
        <Container sx={{ py: { xs: 4, md: 6 }, minHeight: "65vh" }}>
          <Typography variant="h4" fontWeight={900} sx={{ color: "#9F2B48", textAlign: "center", mb: 1 }}>
            رزرو نوبت مشاوره
          </Typography>
          <Typography variant="body1" color="text.secondary" textAlign="center" mb={{ xs: 3, md: 4.5 }}>
            متخصص دلخواه خود را انتخاب کنید؛ در پروفایل او، روز و ساعت و خدمت را انتخاب و آنلاین پرداخت کنید.
          </Typography>

          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems={{ sm: "center" }}
            justifyContent="space-between"
            sx={{
              mb: 4,
              p: 2,
              borderRadius: "20px",
              bgcolor: "rgba(255, 255, 255, 0.72)",
              backdropFilter: "blur(16px)",
              border: "1.5px solid rgba(255, 255, 255, 0.95)",
              boxShadow: "0 10px 28px -8px rgba(184, 59, 82, 0.12)",
            }}
          >
            <FormControl size="small" sx={{ minWidth: 260 }}>
              <InputLabel>فیلتر استان</InputLabel>
              <Select
                value={province}
                label="فیلتر استان"
                onChange={(e) => setProvince(e.target.value)}
                sx={{ borderRadius: "14px", bgcolor: "rgba(255,255,255,0.9)" }}
              >
                <MenuItem value="">همهٔ استان‌ها</MenuItem>
                {provinces.map((p) => (
                  <MenuItem key={p} value={p}>{p}</MenuItem>
                ))}
              </Select>
            </FormControl>
            <Chip
              label={counselors === null ? "در حال بارگذاری..." : `${faNum(visibleCounselors.length)} مشاور قابل رزرو`}
              sx={{
                bgcolor: "rgba(223, 102, 116, 0.12)",
                color: "#9F2B48",
                fontWeight: 800,
                px: 1.5,
                py: 2.2,
                borderRadius: "14px",
              }}
            />
          </Stack>

          {counselors === null && (
            <Stack alignItems="center" py={6} role="status" aria-label="در حال بارگذاری مشاوران">
              <CircularProgress sx={{ color: "#DF6674" }} />
            </Stack>
          )}

          {counselors !== null && visibleCounselors.length === 0 && (
            <Typography textAlign="center" color="text.secondary" py={3}>
              در حال حاضر مشاوری برای رزرو در این استان موجود نیست.
            </Typography>
          )}

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", md: "repeat(3,1fr)" },
              gap: { xs: 2.5, md: 3 },
            }}
          >
            {visibleCounselors.map((c) => (
              <Card
                key={c.id}
                elevation={0}
                sx={{
                  position: "relative",
                  borderRadius: "28px",
                  background: "rgba(255, 255, 255, 0.68)",
                  backdropFilter: "blur(22px) saturate(165%)",
                  border: "1.5px solid rgba(255, 255, 255, 0.95)",
                  outline: "1px solid rgba(223, 102, 116, 0.22)",
                  boxShadow:
                    "0 20px 42px -12px rgba(184, 59, 82, 0.18), 0 8px 18px -6px rgba(30, 27, 36, 0.05), inset 0 2px 0 #FFFFFF",
                  overflow: "hidden",
                  display: "flex",
                  flexDirection: "column",
                  transition: "all 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)",
                  "&:hover": {
                    transform: "translateY(-9px) scale(1.018)",
                    background: "rgba(255, 255, 255, 0.9)",
                    outlineColor: "rgba(223, 102, 116, 0.55)",
                    boxShadow:
                      "0 30px 55px -12px rgba(223, 102, 116, 0.32), 0 12px 24px -6px rgba(30, 27, 36, 0.09), inset 0 2px 0 #FFFFFF",
                  },
                }}
              >
                {/* هدر گرادیان شیشه‌ای بالای کارت مشاور */}
                <Box
                  sx={{
                    height: 82,
                    background: "linear-gradient(135deg, rgba(223,102,116,0.24) 0%, rgba(246,195,172,0.38) 100%)",
                    borderBottom: "1px solid rgba(255,255,255,0.7)",
                  }}
                />
                <CardContent
                  sx={{
                    textAlign: "center",
                    px: 3,
                    pb: 3,
                    pt: 0,
                    mt: "-44px",
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                  }}
                >
                  {c.photo_url ? (
                    <Box
                      component="img"
                      src={c.photo_url}
                      alt={c.name}
                      sx={{
                        width: 86,
                        height: 86,
                        borderRadius: "50%",
                        objectFit: "cover",
                        mx: "auto",
                        mb: 1.5,
                        border: "4px solid #FFFFFF",
                        boxShadow: "0 12px 26px rgba(223,102,116,0.38), 0 0 0 5px rgba(223,102,116,0.14)",
                      }}
                    />
                  ) : (
                    <Avatar
                      sx={{
                        width: 86,
                        height: 86,
                        mx: "auto",
                        mb: 1.5,
                        fontSize: 32,
                        fontWeight: 900,
                        background: "linear-gradient(135deg, #9F2B48 0%, #DF6674 60%, #F2958D 100%)",
                        border: "4px solid #FFFFFF",
                        boxShadow: "0 12px 26px rgba(223,102,116,0.38), 0 0 0 5px rgba(223,102,116,0.14)",
                      }}
                    >
                      {c.name.charAt(0)}
                    </Avatar>
                  )}

                  <Typography variant="h6" fontWeight={900} sx={{ color: "#251F2D" }}>
                    {c.name}
                  </Typography>

                  {c.professional_title && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.4, fontWeight: 500 }}>
                      {c.professional_title}
                    </Typography>
                  )}

                  <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" useFlexGap sx={{ mt: 1.4 }}>
                    {c.specialty && (
                      <Chip
                        size="small"
                        label={c.specialty}
                        sx={{
                          bgcolor: "rgba(223, 102, 116, 0.12)",
                          color: "#9F2B48",
                          fontWeight: 800,
                          border: "1px solid rgba(223, 102, 116, 0.26)",
                        }}
                      />
                    )}
                    {c.province_name && (
                      <Chip
                        size="small"
                        label={`رز — ${c.province_name}`}
                        sx={{
                          bgcolor: "rgba(255, 255, 255, 0.85)",
                          color: "#5C4952",
                          fontWeight: 700,
                          border: "1px solid rgba(223, 102, 116, 0.22)",
                          fontSize: 12,
                        }}
                      />
                    )}
                  </Stack>

                  <Stack
                    direction="row"
                    spacing={0.75}
                    alignItems="center"
                    justifyContent="center"
                    sx={{
                      mt: 1.6,
                      py: 0.6,
                      px: 1.5,
                      mx: "auto",
                      borderRadius: "12px",
                      bgcolor: "rgba(255, 248, 249, 0.8)",
                      border: "1px solid rgba(223, 102, 116, 0.14)",
                    }}
                  >
                    <Stars value={c.rating_avg ?? null} />
                    <Typography variant="body2" fontWeight={800} color="text.primary">
                      {c.rating_avg ? faNum(c.rating_avg) : "جدید"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      ({faNum(c.review_count)} نظر)
                    </Typography>
                  </Stack>

                  <Box sx={{ flex: 1 }} />

                  <Button
                    component={RouterLink}
                    to={`/specialist/${encodeURIComponent(c.id)}`}
                    variant="contained"
                    fullWidth
                    sx={{
                      mt: 2.2,
                      py: 1.15,
                      borderRadius: "16px",
                      fontWeight: 800,
                      fontSize: 14.5,
                      background: "linear-gradient(135deg, #9F2B48 0%, #DF6674 55%, #EE8691 100%)",
                      borderBottom: "3.5px solid #7C1932",
                      boxShadow: "0 10px 22px -6px rgba(184, 59, 82, 0.52), inset 0 1px 0 rgba(255,255,255,0.45)",
                      "&:hover": {
                        transform: "translateY(-2px)",
                        boxShadow: "0 14px 28px -6px rgba(223, 102, 116, 0.68)",
                      },
                      transition: "all 0.24s ease",
                    }}
                  >
                    رزرو نوبت
                  </Button>
                </CardContent>
              </Card>
            ))}
          </Box>
        </Container>
      </Box>
      <Footer />
    </Box>
  );
}
