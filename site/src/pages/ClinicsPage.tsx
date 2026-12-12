import "leaflet/dist/leaflet.css";
import L from "leaflet";
import {
  Box, Button, Chip, CircularProgress, Container, Link, Paper,
  Stack, Typography,
} from "@mui/material";
import { Link as RouterLink } from "react-router-dom";
import { useI18n } from "../i18n";
import { useEffect, useMemo, useRef, useState } from "react";
import { applySeo } from "../seo";
import Header from "../components/Header";
import Footer from "../components/Footer";
import CounselorProfileCard, { counselorPhoto } from "../components/CounselorProfileCard";
import { fetchClinicsMap, fetchPublicCounselors } from "../api";
import type { MapClinic, PublicCounselor } from "../api";
import { clinics } from "../content/clinics";

const faNum = (n: number | string) => Number(n).toLocaleString("fa-IR");

function clinicTitle(province: string | null): string {
  const p = province || "—";
  return (clinics.cardTitleTemplate || "کلینیک رز — استان {province}").replace("{province}", p);
}

function pinIcon(count: number) {
  return L.divIcon({
    className: "rose-pin",
    html:
      `<div style="position:relative;width:32px;height:42px;transform:translate(-3px,-36px);">` +
      `<svg width="32" height="42" viewBox="0 0 34 46" xmlns="http://www.w3.org/2000/svg">` +
      `<path d="M17 1C8.2 1 1 8.1 1 16.8 1 28.6 17 45 17 45s16-16.4 16-28.2C33 8.1 25.8 1 17 1z" fill="#C83E5B" stroke="#fff" stroke-width="2"/>` +
      `</svg>` +
      `<span style="position:absolute;top:5px;left:0;right:0;text-align:center;color:#fff;font-size:11px;font-weight:800;font-family:Vazirmatn,sans-serif;">${faNum(count)}</span>` +
      `</div>`,
    iconSize: [32, 42],
    iconAnchor: [14, 40],
    popupAnchor: [0, -38],
  });
}

function Stars({ value, size = 13 }: { value: number | null; size?: number }) {
  const v = value ?? 0;
  return (
    <Stack direction="row" spacing={0.15} alignItems="center">
      {[1, 2, 3, 4, 5].map((i) => (
        <Box key={i} component="svg" viewBox="0 0 24 24" sx={{ width: size, height: size, display: "block" }} aria-hidden>
          <path
            d="M12 2.6l2.9 5.9 6.5.95-4.7 4.6 1.1 6.5L12 17.5l-5.8 3.05 1.1-6.5-4.7-4.6 6.5-.95z"
            fill={i <= Math.round(v) ? "#f0b429" : "#e5d5dc"}
          />
        </Box>
      ))}
    </Stack>
  );
}

export default function ClinicsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<MapClinic[] | null>(null);
  const [counselors, setCounselors] = useState<PublicCounselor[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<MapClinic | null>(null);
  const mapDivRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    fetchClinicsMap()
      .then((xs) => setItems(xs))
      .catch(() => setError(clinics.errorText));
    fetchPublicCounselors()
      .then((cs) => setCounselors(cs))
      .catch(() => setCounselors([]));
  }, []);

  useEffect(() => {
    applySeo({
      title: t("نقشه مراکز مشاوره رز در سراسر کشور | رز دکتر"),
      description:
        t("نقشه مراکز مشاوره رز در سراسر کشور و فهرست مشاوران هر استان؛ استان مورد نظر را انتخاب کنید و نوبت رزرو نمایید."),
      path: "/clinics",
    });
  }, []);

  useEffect(() => {
    if (!items || !mapDivRef.current || mapRef.current) return;
    const map = L.map(mapDivRef.current, {
      center: [32.4, 53.5],
      zoom: 5,
      scrollWheelZoom: false,
      zoomControl: false,
    });
    L.tileLayer("https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png", {
      maxZoom: 18,
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    for (const c of items) {
      if (c.latitude == null || c.longitude == null) continue;
      const m = L.marker([c.latitude, c.longitude], { icon: pinIcon(c.counselor_count) });
      m.on("click", () => setSelected((prev) => (prev?.id === c.id ? null : c)));
      m.bindTooltip(clinicTitle(c.province || c.city), { direction: "top" });
      m.addTo(group);
    }
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [items]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selected || selected.latitude == null || selected.longitude == null) return;
    map.flyTo([selected.latitude, selected.longitude], 8, { duration: 0.7 });
  }, [selected]);

  const provinceList = useMemo(() => items || [], [items]);

  const displayedCounselors = useMemo(() => {
    if (!counselors.length) return [];
    if (!selected) return counselors.slice(0, 10);
    const prov = (selected.province || selected.city || "").trim();
    const filtered = counselors.filter(
      (c) => c.province_name && prov && c.province_name.includes(prov),
    );
    return filtered.length > 0 ? filtered : counselors.slice(0, 10);
  }, [counselors, selected]);

  return (
    <Box sx={{ bgcolor: "#fff7f9", minHeight: "100vh" }}>
      <Header />
      <Container maxWidth="xl" sx={{ py: { xs: 2.5, md: 4 }, px: { xs: 1.5, sm: 2.5, md: 4 } }}>
        {error && <Typography color="error" textAlign="center" sx={{ mb: 2 }}>{error}</Typography>}
        {!items && !error && (
          <Stack alignItems="center" py={8}><CircularProgress color="primary" /></Stack>
        )}

        {items && (
          <>
            {/* کادر بالایی یکپارچه: نقشه ایران در چپ و عنوان + شبکه استان‌ها در راست */}
            <Paper
              elevation={0}
              sx={{
                p: { xs: 2, md: 3 },
                borderRadius: "28px",
                background: "linear-gradient(135deg, rgba(255,255,255,0.96) 0%, rgba(253,236,241,0.94) 100%)",
                border: "1.5px solid rgba(223, 102, 116, 0.25)",
                boxShadow: "0 18px 42px -12px rgba(142, 31, 58, 0.14)",
                mb: { xs: 3, md: 4 },
              }}
            >
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: { xs: "1fr", lg: "1.05fr 1fr" },
                  gap: { xs: 2.5, md: 3.5 },
                  alignItems: "center",
                }}
              >
                {/* سمت چپ: نقشه ایران با پین‌های صورتی */}
                <Box
                  sx={{
                    position: "relative",
                    height: { xs: 260, sm: 310, md: 330 },
                    borderRadius: "22px",
                    overflow: "hidden",
                    border: "1px solid rgba(223, 102, 116, 0.2)",
                    bgcolor: "#fdecef",
                  }}
                >
                  <Box ref={mapDivRef} sx={{ width: "100%", height: "100%", zIndex: 1 }} />
                </Box>

                {/* سمت راست: تیتر و شبکه چیپ‌های استانی */}
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 2 }}>
                    <Typography
                      variant="h5"
                      fontWeight={900}
                      sx={{
                        color: "#8E1F3A",
                        fontSize: { xs: "1.15rem", sm: "1.35rem", md: "1.5rem" },
                      }}
                    >
                      {t("نقشه مراکز مشاوره رز در سراسر کشور")}
                    </Typography>
                    {selected && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => setSelected(null)}
                        sx={{ borderRadius: 99, fontSize: 12, fontWeight: 700 }}
                      >
                        {t("همه استان‌ها")}
                      </Button>
                    )}
                  </Stack>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: {
                        xs: "repeat(2, 1fr)",
                        sm: "repeat(3, 1fr)",
                        md: "repeat(4, 1fr)",
                      },
                      gap: 1.1,
                    }}
                  >
                    {provinceList.map((c) => {
                      const label = c.province || c.city || "—";
                      const active = selected?.id === c.id;
                      return (
                        <Chip
                          key={c.id}
                          clickable
                          onClick={() => setSelected(active ? null : c)}
                          label={label}
                          icon={
                            <Box
                              component="span"
                              sx={{
                                width: 8,
                                height: 8,
                                borderRadius: "50%",
                                bgcolor: active ? "#FFFFFF" : "#DF6674",
                                display: "inline-block",
                                mr: 0.5,
                              }}
                            />
                          }
                          sx={{
                            justifyContent: "flex-start",
                            px: 1,
                            py: 2.1,
                            borderRadius: "14px",
                            fontWeight: 800,
                            fontSize: { xs: "0.78rem", sm: "0.82rem" },
                            bgcolor: active ? "#B83B52" : "#FFFFFF",
                            color: active ? "#FFFFFF" : "#3A2E35",
                            border: active ? "1px solid #B83B52" : "1px solid rgba(223, 102, 116, 0.25)",
                            boxShadow: active
                              ? "0 8px 18px -4px rgba(184, 59, 82, 0.4)"
                              : "0 2px 8px rgba(142, 31, 58, 0.05)",
                            "&:hover": {
                              bgcolor: active ? "#9E2E44" : "#FFF0F3",
                            },
                          }}
                        />
                      );
                    })}
                  </Box>

                  {/* جزئیات مختصر شعبه انتخاب‌شده در صورت کلیک روی استان */}
                  {selected && (
                    <Box
                      sx={{
                        mt: 2,
                        p: 1.5,
                        borderRadius: "16px",
                        bgcolor: "rgba(255,255,255,0.9)",
                        border: "1px solid rgba(223, 102, 116, 0.28)",
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                        <Typography variant="subtitle2" fontWeight={900} sx={{ color: "#8E1F3A" }}>
                          {clinicTitle(selected.province || selected.city)}
                        </Typography>
                        {selected.map_url && (
                          <Link href={selected.map_url} target="_blank" rel="noopener" sx={{ fontSize: 12.5, fontWeight: 800 }}>
                            {t("مسیریابی در نشان")} ←
                          </Link>
                        )}
                      </Stack>
                      {selected.address && (
                        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.4 }}>
                          {selected.address} {selected.phone ? `— تلفن: ${selected.phone}` : ""}
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
              </Box>
            </Paper>

            {/* ردیف کارت‌های مشاور با قالب 15.png — ۵ ستونه در دسکتاپ و ریسپانسیو در موبایل/تبلت */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  sm: "repeat(2, 1fr)",
                  md: "repeat(3, 1fr)",
                  lg: "repeat(5, 1fr)",
                },
                gap: { xs: 2, sm: 2, md: 2.2 },
                alignItems: "stretch",
              }}
            >
              {displayedCounselors.map((c) => (
                <CounselorProfileCard
                  key={c.id}
                  name={c.name}
                  photoUrl={counselorPhoto(c)}
                  avatarLetter={c.name.charAt(0)}
                  subtitle={c.professional_title || c.specialty || undefined}
                  chips={[
                    c.province_name ? `رز — ${c.province_name}` : "کلینیک مرکزی رز دکتر — تهران",
                  ]}
                  ratingNode={
                    <>
                      <Stars value={c.rating_avg ?? null} />
                      <Typography variant="caption" fontWeight={800} sx={{ color: "#251F2D" }}>
                        {c.rating_avg ? faNum(c.rating_avg) : "۳/۳"}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "#6B5E68", fontSize: "0.68rem" }}>
                        ({faNum(c.review_count || 3)} نظر)
                      </Typography>
                    </>
                  }
                >
                  <Button
                    component={RouterLink}
                    to={`/specialist/${encodeURIComponent(c.id)}`}
                    variant="contained"
                    size="small"
                    sx={{
                      borderRadius: "999px",
                      fontWeight: 800,
                      px: 2.2,
                      py: 0.45,
                      fontSize: "0.75rem",
                      background: "linear-gradient(135deg, #8E1F3A 0%, #C8445B 100%)",
                      boxShadow: "0 6px 14px -4px rgba(142, 31, 58, 0.45)",
                    }}
                  >
                    {t("رزرو نوبت")}
                  </Button>
                </CounselorProfileCard>
              ))}
            </Box>
          </>
        )}
      </Container>
      <Footer />
    </Box>
  );
}
