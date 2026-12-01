import { useRef, useState } from "react";
import { Alert, Box, Button, Checkbox, Chip, FormControlLabel, LinearProgress, MenuItem,
  Paper, Stack, TextField, Typography } from "@mui/material";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, errDetail } from "../api/client";

const types = { video: "ویدئو", audio: "صوت", pdf: "PDF", slide: "اسلاید", image: "تصویر", document: "سند", external_link: "پیوند خارجی" };
const statuses = { draft: "پیش‌نویس", published: "منتشرشده", archived: "بایگانی‌شده" };
const scans: Record<string, string> = { pending: "در انتظار اسکن", clean: "پاک", quarantined: "قرنطینه", failed: "اسکن ناموفق" };

type Form = {
  title: string; description: string; material_type: keyof typeof types; external_url: string;
  is_preview: boolean; is_downloadable: boolean; sort_order: number; status: keyof typeof statuses;
};
type Item = Form & { id: string; filename: string; scan_status: string; source_type: string; managed: boolean };
const blank: Form = { title: "", description: "", material_type: "pdf", external_url: "",
  is_preview: false, is_downloadable: false, sort_order: 0, status: "draft" };

export default function SessionMaterialsManager({ sessionId }: { sessionId: string }) {
  const key = ["academy-managed-materials", sessionId];
  const query = useQueryClient();
  const base = `/academy-admin/sessions/${sessionId}/materials`;
  const route = (id: string) => `/academy-admin/materials/${id}`;
  const [form, setForm] = useState<Form>(blank);
  const [file, setFile] = useState<File | null>(null);
  const [editing, setEditing] = useState<Item | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [scanNotice, setScanNotice] = useState("");
  const controller = useRef<AbortController>();
  const external = form.material_type === "external_link";
  const list = useQuery({ queryKey: key, queryFn: async () => (await apiClient.get<{ items: Item[] }>(base)).data.items });
  const action = useMutation({
    mutationFn: async (target?: Item) => {
      if (target) { await apiClient.delete(route(target.id)); return; }
      const payload = { ...form, external_url: external ? form.external_url : undefined,
        is_downloadable: external ? false : form.is_downloadable };
      if (editing && !replacing) return (await apiClient.patch<Item>(route(editing.id), payload)).data;
      const body = new FormData();
      if (file) body.append("file", file);
      if (!replacing) body.append("metadata", JSON.stringify(payload));
      controller.current = new AbortController();
      try {
        return (await apiClient.post<Item>(replacing && editing ? `${route(editing.id)}/replace` : base, body, {
          timeout: 0, signal: controller.current.signal,
          onUploadProgress: (event) => setPercent(event.total ? Math.round(event.loaded * 100 / event.total) : null),
        })).data;
      } finally {
        controller.current = undefined;
      }
    },
    onSuccess: (item) => {
      setScanNotice(item && item.scan_status !== "clean" ? scans[item.scan_status] : "");
      reset();
      void query.invalidateQueries({ queryKey: key });
    },
  });
  function reset() { setForm(blank); setFile(null); setEditing(null); setReplacing(false); setPercent(null); }
  function change<K extends keyof Form>(key: K, value: Form[K]) { setForm(old => ({ ...old, [key]: value })); }
  function choose(item: Item, replace = false) {
    setEditing(item); setReplacing(replace); setFile(null); setPercent(null); action.reset();
    const { title, description, material_type, external_url, is_preview, is_downloadable, sort_order, status } = item;
    setForm({ title, description: description ?? "", material_type, external_url: external_url ?? "",
      is_preview, is_downloadable, sort_order, status });
  }
  const needsFile = replacing || (!editing && !external);
  return (
    <Stack spacing={2} sx={{ my: 1 }}>
      {list.error && <Alert severity="error">{errDetail(list.error)}</Alert>}
      {action.error && <Alert severity="error">{errDetail(action.error)}</Alert>}
      {scanNotice && <Alert severity="warning">{scanNotice}؛ منبع در سایت منتشر نشد.</Alert>}
      {list.isPending && <LinearProgress />}
      {list.data?.map(item => (
        <Paper key={item.id} variant="outlined" sx={{ p: 1.5 }}>
          <Stack direction="row" flexWrap="wrap" useFlexGap gap={1} alignItems="center">
            <Typography fontWeight={700} sx={{ flex: "1 1 160px", overflowWrap: "anywhere" }}>{item.title}</Typography>
            <Chip size="small" label={types[item.material_type] ?? item.material_type} />
            <Chip size="small" label={statuses[item.status]} />
            <Chip size="small" label={scans[item.scan_status]} color={item.scan_status === "clean" ? "success" : "warning"} />
            <Button size="small" disabled={action.isPending} onClick={() => choose(item)}>ویرایش</Button>
            {item.source_type === "uploaded" && item.status !== "archived" &&
              <Button size="small" disabled={action.isPending} onClick={() => choose(item, true)}>جایگزینی فایل</Button>}
            {item.status !== "archived" &&
              <Button size="small" color="error" disabled={action.isPending}
                onClick={() => { if (window.confirm(`«${item.title}» بایگانی شود؟`)) action.mutate(item); }}>بایگانی</Button>}
          </Stack>
        </Paper>
      ))}
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Stack spacing={1.5}>
          <Typography fontWeight={700}>{replacing ? `جایگزینی فایل «${form.title}»` : editing ? "ویرایش منبع" : "افزودن منبع"}</Typography>
          {!replacing && <>
            <TextField label="عنوان" value={form.title} onChange={(e) => change("title", e.target.value)} />
            <TextField label="توضیحات" value={form.description} onChange={(e) => change("description", e.target.value)} multiline />
            <TextField select label="نوع منبع" value={form.material_type}
              onChange={(e) => { change("material_type", e.target.value as Form["material_type"]); setFile(null); }}>
              {Object.entries(types).filter(([key]) => !editing || (key === "external_link") === external)
                .map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </TextField>
            {external && <TextField label="نشانی خارجی HTTPS" dir="ltr" value={form.external_url} onChange={(e) => change("external_url", e.target.value)} />}
            <TextField label="ترتیب" type="number" value={form.sort_order} onChange={(e) => change("sort_order", Number(e.target.value))} />
            <TextField select label="وضعیت انتشار" value={form.status} onChange={(e) => change("status", e.target.value as Form["status"])}>
              {Object.entries(statuses).filter(([value]) => !!editing || value !== "archived")
                .map(([value, label]) => <MenuItem key={value} value={value}>{label}</MenuItem>)}
            </TextField>
            <Stack direction="row" flexWrap="wrap">
              <FormControlLabel label="پیش‌نمایش رایگان" control={<Checkbox checked={form.is_preview} onChange={(e) => change("is_preview", e.target.checked)} />} />
              {!external && <FormControlLabel label="دانلود مجاز" control={<Checkbox checked={form.is_downloadable} onChange={(e) => change("is_downloadable", e.target.checked)} />} />}
            </Stack>
          </>}
          {needsFile && <Box onDragOver={(e) => e.preventDefault()} onDrop={(e) => {
            e.preventDefault(); if (!action.isPending) setFile(e.dataTransfer.files[0] ?? null);
          }} sx={{ p: 1.5, border: "1px dashed", borderColor: "divider", borderRadius: 2 }}>
            <Button component="label" disabled={action.isPending}>{file?.name ?? "انتخاب فایل یا کشیدن فایل به این قسمت"}
              <input hidden type="file" accept=".mp4,.webm,.mp3,.m4a,.ogg,.wav,.pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx"
                onChange={(e) => { setFile(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            </Button>
          </Box>}
          {action.isPending && needsFile && <>
            <LinearProgress variant={percent === null ? "indeterminate" : "determinate"} value={percent ?? 0} />
            <Typography variant="caption">{percent === 100 ? "در حال اسکن و ذخیره…" : percent === null ? "در حال بارگذاری…" : `${percent}٪ ارسال شده`}</Typography>
          </>}
          <Stack direction="row" spacing={1}>
            <Button type="button" variant="contained"
              disabled={action.isPending || !form.title.trim() || (needsFile && !file) || (external && !form.external_url.trim())}
              onClick={() => action.mutate(undefined)}>
              {action.error ? "تلاش مجدد" : replacing ? "بارگذاری نسخه جدید" : "ذخیره منبع"}
            </Button>
            {action.isPending && needsFile && <Button onClick={() => controller.current?.abort()}>لغو درخواست</Button>}
            {editing && <Button disabled={action.isPending} onClick={() => { reset(); action.reset(); }}>انصراف</Button>}
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  );
}
