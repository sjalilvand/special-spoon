// فاز ۸۶ - آکادمی رز دکتر: ویترین عمومی دوره‌ها (فهرست + فیلتر دسته)
import { Box, Card, CardContent, CardMedia, Chip, Container, Paper, Skeleton, Stack, Typography, Button, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router-dom";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { CART_EVENT, addToCart, cartCount, fetchAcademyCourses, fetchAcademyTopics, getStoredUser, type AcademyCourseSummary } from "../academy";

const fa = (n: number) => n.toLocaleString("fa-IR");

function PriceBadge({ c }: { c: AcademyCourseSummary }) {
  if (c.is_free) return <Chip size="small" color="success" label="رایگان" sx={{ fontWeight: 700 }} />;
  return <Chip size="small" label={`${fa(c.price_amount)} ریال`} sx={{ fontWeight: 700, bgcolor: "#fbe9ee", color: "primary.main" }} />;
}

export default function AcademyPage() {
  const [courses, setCourses] = useState<AcademyCourseSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [topics, setTopics] = useState<{ slug: string; name: string }[]>([]);
  const [topic, setTopic] = useState<string>("");
  const [cart, setCart] = useState(0);
  const [user, setUser] = useState(getStoredUser());

  useEffect(() => {
    document.title = "آکادمی رز دکتر | آموزش روان‌شناسی";
    fetchAcademyTopics().then(({ items }) => setTopics(items)).catch(() => {});
    setCart(cartCount());
    const onCart = () => setCart(cartCount());
    window.addEventListener(CART_EVENT, onCart);
    const iv = setInterval(() => setUser(getStoredUser()), 1500);
    return () => {
      window.removeEventListener(CART_EVENT, onCart);
      clearInterval(iv);
    };
  }, []);

  const pageSize = 12;
  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    setCourses(null);
    const timeout = window.setTimeout(() => {
      fetchAcademyCourses({ topic, search, limit: pageSize, offset: page * pageSize, signal: controller.signal })
        .then(({ items, has_more }) => { setCourses(items); setHasMore(has_more); })
        .catch((err: Error) => {
          if (!controller.signal.aborted) { setError(err.message); setCourses([]); }
        });
    }, 250);
    return () => { window.clearTimeout(timeout); controller.abort(); };
  }, [page, search, topic]);

  const list = courses ?? [];

  return (
    <Box>
      <Header />
      <Box sx={{ background: "linear-gradient(180deg,#fdf3f5 0%,#ffffff 100%)", pb: 6 }}>
        <Container maxWidth="lg" sx={{ py: { xs: 4, md: 6 }, minHeight: "55vh" }}>
          <Stack direction="row" alignItems="center" spacing={1.5} flexWrap="wrap" useFlexGap>
            <Typography variant="h4" fontWeight={800} color="primary.main">آکادمی رز دکتر</Typography>
            <Chip size="small" label="دوره‌های آموزشی" variant="outlined" />
            <Box flexGrow={1} />
            <Button component={RouterLink} to="/academy/articles" size="small">
              مطالب آموزشی
            </Button>
            <Button component={RouterLink} to="/academy/certificates/verify" size="small">استعلام گواهی</Button>
            {user && (
              <Button component={RouterLink} to="/academy/my" variant="outlined" size="small">
                دوره‌های من
              </Button>
            )}
            <Button component={RouterLink} to="/academy/cart" variant="contained" size="small">
              سبد خرید{cart > 0 ? ` (${fa(cart)})` : ""}
            </Button>
          </Stack>
          <Typography variant="body2" color="text.secondary" mt={1} sx={{ lineHeight: 2 }}>
            ویدئو، پادکست و فایل‌های آموزشی هر جلسه را از صفحه دوره باز کنید.
          </Typography>

          <TextField label="جست‌وجوی دوره" size="small" value={search} sx={{ mt: 2 }}
            onChange={(event) => { setPage(0); setSearch(event.target.value); }} />
          {topics.length > 0 && (
            <Stack direction="row" spacing={1} mt={2.5} flexWrap="wrap" useFlexGap>
              <Chip label="همه" onClick={() => { setPage(0); setTopic(""); }} color={topic === "" ? "primary" : "default"} variant={topic === "" ? "filled" : "outlined"} />
              {topics.map(({ slug, name }) => (
                <Chip key={slug} label={name} onClick={() => { setPage(0); setTopic(slug); }} color={topic === slug ? "primary" : "default"} variant={topic === slug ? "filled" : "outlined"} />
              ))}
            </Stack>
          )}

          {error && (
            <Paper sx={{ p: 3, mt: 3, textAlign: "center", color: "error.main", border: "1px solid #f0d9df" }}>
              {error}
            </Paper>
          )}

          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "repeat(2,1fr)", md: "repeat(3,1fr)" }, gap: { xs: 2, md: 3 }, mt: 3 }}>
            {!courses && Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} variant="rounded" height={280} />)}
            {list.map((c) => (
              <Card
                key={c.id}
                elevation={0}
                sx={{
                  height: "100%", borderRadius: "18px", border: "1px solid #f3e2e7",
                  display: "flex", flexDirection: "column", overflow: "hidden",
                  transition: "transform .2s ease, box-shadow .2s ease",
                  "&:hover": { transform: "translateY(-4px)", boxShadow: "0 14px 34px rgba(124,39,64,.12)" },
                }}
              >
                <Box component={RouterLink} to={`/academy/c/${c.slug}`} sx={{ display: "block", textDecoration: "none" }}>
                  {c.cover_image_url ? (
                    <CardMedia component="img" image={c.cover_image_url} alt={c.title} sx={{ height: 170, objectFit: "cover" }} />
                  ) : (
                    <Box sx={{
                      height: 170, display: "flex", alignItems: "center", justifyContent: "center",
                      background: "linear-gradient(150deg,#7c2740,#a83a54 60%,#5c4a6e)", color: "#fff", fontSize: 40,
                    }}>
                      ✦
                    </Box>
                  )}
                </Box>
                <CardContent sx={{ p: 2.4, display: "flex", flexDirection: "column", gap: 1, flexGrow: 1 }}>
                  <Stack direction="row" alignItems="center" spacing={1} flexWrap="wrap" useFlexGap>
                    <PriceBadge c={c} />
                    {c.free_episodes_count > 0 && (
                      <Chip size="small" variant="outlined" label={`${fa(c.free_episodes_count)} جلسه رایگان`} />
                    )}
                  </Stack>
                  <Typography variant="h6" fontWeight={800} component={RouterLink} to={`/academy/c/${c.slug}`}
                    sx={{ textDecoration: "none", color: "text.primary", "&:hover": { color: "primary.main" } }}>
                    {c.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.9, flexGrow: 1 }}>
                    {c.summary ?? ""}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {c.episodes_count > 0 ? `${fa(c.episodes_count)} جلسه • ${fa(c.total_minutes)} دقیقه` : "به‌زودی"}
                    {c.topic_name ? ` • ${c.topic_name}` : ""}
                  </Typography>
                  <Stack direction="row" spacing={1} mt={0.5}>
                    <Button size="small" component={RouterLink} to={`/academy/c/${c.slug}`} variant="contained" fullWidth>
                      مشاهده دوره
                    </Button>
                  </Stack>
                  {!c.is_free && (
                    <Button size="small" variant="outlined"
                      onClick={() => { addToCart(c.id); setCart(cartCount()); }}>
                      افزودن به سبد
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </Box>

          {courses && list.length === 0 && !error && (
            <Paper sx={{ p: 4, mt: 3, textAlign: "center" }}>
              <Typography variant="body1" color="text.secondary">
                هنوز دوره‌ای منتشر نشده است — به‌زودی دوره‌های آکادمی رز دکتر اینجا قرار می‌گیرد.
              </Typography>
            </Paper>
          )}
          {courses && (page > 0 || hasMore) && (
            <Stack direction="row" spacing={2} justifyContent="center" mt={3}>
              <Button disabled={page === 0} onClick={() => setPage((value) => value - 1)}>صفحه قبلی</Button>
              <Button disabled={!hasMore} onClick={() => setPage((value) => value + 1)}>صفحه بعدی</Button>
            </Stack>
          )}
        </Container>
      </Box>
      <Footer />
    </Box>
  );
}
