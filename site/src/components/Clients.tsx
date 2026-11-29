import { Box, Button, Container, Stack, Typography } from "@mui/material";
import { Link } from "react-router-dom";
import { clients } from "../content/clients";
import { useSiteContentVersion } from "../SiteContentProvider";

export default function Clients({ onHome = false }: { onHome?: boolean }) {
  useSiteContentVersion();
  const entries = onHome ? clients.items.slice(0, 6) : clients.items;
  return (
    <Box component="section" id={onHome ? "clients" : undefined} aria-labelledby="clients-title"
      sx={{ py: { xs: 5, md: 8 }, bgcolor: onHome ? "#faf4f6" : "background.default" }}>
      <Container maxWidth="lg">
        <Stack direction="row" flexWrap="wrap" useFlexGap spacing={2} alignItems="center"
          justifyContent="space-between" mb={3}>
          <Typography id="clients-title" component={onHome ? "h2" : "h1"} variant={onHome ? "h5" : "h4"}
            color="primary.main" fontWeight={800}>مشتریان ما</Typography>
          {onHome && <Button component={Link} to="/clients" variant="outlined">مشاهده مشتریان</Button>}
        </Stack>
        {entries.length ? (
          <Box component="ul" sx={{
            m: 0, p: 0, listStyle: "none", display: "grid", gap: 2,
            gridTemplateColumns: { xs: "repeat(2, minmax(0,1fr))", md: "repeat(3, minmax(0,1fr))" },
          }}>
            {entries.map((entry, index) => (
              <Box component="li" key={`${entry.website}-${index}`}>
                <Stack component="a" href={entry.website} target="_blank" rel="noopener noreferrer"
                  aria-label={`وب‌سایت ${entry.name} (زبانه جدید)`} alignItems="center" spacing={1.5} sx={{
                    height: "100%", textDecoration: "none", p: { xs: 2, sm: 3 },
                    border: "1px solid", borderColor: "divider", borderRadius: 3,
                    bgcolor: "background.paper", color: "text.primary", textAlign: "center",
                    "&:focus-visible, &:hover": { borderColor: "primary.main", color: "primary.main" },
                  }}>
                  <Box component="img" src={entry.img} alt="" loading="lazy"
                    sx={{ width: "100%", maxWidth: 180, height: { xs: 64, sm: 88 }, objectFit: "contain" }} />
                  <Typography fontWeight={700}>{entry.name}</Typography>
                  {!onHome && entry.desc && <Typography variant="body2" color="text.secondary">{entry.desc}</Typography>}
                </Stack>
              </Box>
            ))}
          </Box>
        ) : <Typography color="text.secondary">هنوز مشتری‌ای معرفی نشده است.</Typography>}
      </Container>
    </Box>
  );
}
