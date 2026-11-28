import { Alert, Button, Container, Paper, Stack, TextField, Typography } from "@mui/material";
import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import Footer from "../components/Footer";
import Header from "../components/Header";

type Verification = {
  valid: boolean;
  certificate_number: string;
  title: string;
  holder_name: string | null;
  issued_at: string | null;
};

export default function AcademyCertificateVerifyPage() {
  const [params] = useSearchParams();
  const [number, setNumber] = useState(params.get("number") ?? "");
  const [result, setResult] = useState<Verification | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function verify() {
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const query = new URLSearchParams({ number: number.trim() });
      const response = await fetch(`/api/v1/academy/certificates/verify?${query.toString()}`);
      if (response.status === 404) throw new Error("گواهی با این شماره یافت نشد.");
      if (!response.ok) throw new Error("استعلام گواهی انجام نشد.");
      setResult(await response.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : "استعلام گواهی انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Header />
      <Container maxWidth="sm" sx={{ py: 6, minHeight: "55vh" }}>
        <Paper variant="outlined" sx={{ p: { xs: 2, sm: 4 } }}>
          <Stack spacing={2} component="form" onSubmit={(event) => { event.preventDefault(); void verify(); }}>
            <Typography component="h1" variant="h4">استعلام گواهی آکادمی</Typography>
            <TextField label="شماره گواهی" value={number} onChange={(event) => setNumber(event.target.value)}
              inputProps={{ minLength: 4, maxLength: 40, dir: "ltr" }} required />
            <Button type="submit" variant="contained" disabled={busy || number.trim().length < 4}>استعلام</Button>
            {error && <Alert severity="error">{error}</Alert>}
            {result && (
              <Alert severity={result.valid ? "success" : "warning"}>
                <Typography fontWeight={700}>{result.valid ? "گواهی معتبر است" : "گواهی باطل شده است"}</Typography>
                <Typography>{result.title}</Typography>
                {result.holder_name && <Typography>{result.holder_name}</Typography>}
                {result.issued_at && <Typography>
                  {new Date(result.issued_at).toLocaleDateString("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran" })}
                </Typography>}
                <Typography dir="ltr">{result.certificate_number}</Typography>
              </Alert>
            )}
          </Stack>
        </Paper>
      </Container>
      <Footer />
    </>
  );
}
