import { Alert, Box, Button, Container, Paper, Stack, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { fetchAcademyArticle, fetchAcademyArticles, type AcademyArticle } from "../academy";
import Footer from "../components/Footer";
import Header from "../components/Header";

export default function AcademyArticlesPage() {
  const { slug } = useParams<{ slug: string }>();
  const [articles, setArticles] = useState<AcademyArticle[] | null>(null);
  const [article, setArticle] = useState<(AcademyArticle & { body: string }) | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setError("");
    setArticle(null);
    setArticles(null);
    window.scrollTo(0, 0);
    document.title = "مطالب آموزشی | آکادمی رز دکتر";
    const request = slug
      ? fetchAcademyArticle(slug).then((result) => {
          if (active) { setArticle(result); document.title = `${result.title} | آکادمی رز دکتر`; }
        })
      : fetchAcademyArticles().then(({ items }) => { if (active) setArticles(items); });
    request.catch((err: Error) => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [slug]);

  return (
    <>
      <Header />
      <Container maxWidth="md" sx={{ py: 4, minHeight: "55vh" }}>
        <Stack spacing={2}>
          <Box>
            <Button component={Link} to={slug ? "/academy/articles" : "/academy"}>
              {slug ? "همه مطالب آموزشی" : "بازگشت به آکادمی"}
            </Button>
          </Box>
          <Typography component="h1" variant="h4">
            {article?.title ?? "مطالب آموزشی"}
          </Typography>
          {error && <Alert severity="error">{error}</Alert>}
          {!article && !articles && !error && <Typography>در حال بارگذاری…</Typography>}
          {article && (
            <Paper component="article" variant="outlined" sx={{ p: { xs: 2, md: 4 } }}>
              <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", lineHeight: 2.1 }}>{article.body}</Typography>
            </Paper>
          )}
          {articles?.length === 0 && <Typography>هنوز مطلبی منتشر نشده است.</Typography>}
          {articles?.map((item) => (
            <Paper key={item.id} variant="outlined" sx={{ p: 2 }}>
              <Button component={Link} to={`/academy/articles/${encodeURIComponent(item.slug)}`}>{item.title}</Button>
              {item.summary && <Typography color="text.secondary">{item.summary}</Typography>}
            </Paper>
          ))}
        </Stack>
      </Container>
      <Footer />
    </>
  );
}
