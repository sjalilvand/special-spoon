import { useEffect, useRef } from "react";
import { Box, Button, Stack, Typography } from "@mui/material";

export default function LessonEditor({ value, onChange }: { value: string; onChange: (html: string) => void }) {
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (editor.current && editor.current.innerHTML !== value) editor.current.innerHTML = value;
  }, [value]);

  function run(command: string, argument?: string) {
    editor.current?.focus();
    document.execCommand(command, false, argument);
    if (editor.current) onChange(editor.current.innerHTML);
  }
  function insertUrl(command: "createLink" | "insertImage") {
    const url = window.prompt(command === "createLink" ? "نشانی پیوند HTTPS" : "نشانی تصویر HTTPS");
    if (url && /^https?:\/\//i.test(url)) run(command, url.trim());
  }

  return (
    <Stack spacing={1}>
      <Typography fontWeight={700}>صفحه آموزشی جلسه</Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => run("bold")}>پررنگ</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => run("italic")}>مورب</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => run("formatBlock", "h2")}>تیتر</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => run("insertUnorderedList")}>فهرست</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => insertUrl("createLink")}>پیوند</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => insertUrl("insertImage")}>تصویر</Button>
        <Button size="small" onMouseDown={(e) => e.preventDefault()} onClick={() => run("insertHTML",
          "<table><tbody><tr><th>عنوان</th><th>عنوان</th></tr><tr><td>متن</td><td>متن</td></tr></tbody></table><p><br></p>")}>جدول</Button>
      </Stack>
      <Box ref={editor} contentEditable suppressContentEditableWarning role="textbox" aria-multiline aria-label="متن صفحه آموزشی"
        onInput={(event) => onChange(event.currentTarget.innerHTML)}
        onPaste={(event) => { event.preventDefault(); run("insertText", event.clipboardData.getData("text/plain")); }}
        sx={{ minHeight: 120, p: 1.5, border: "1px solid", borderColor: "divider", borderRadius: 1,
          overflowWrap: "anywhere", "& img": { maxWidth: "100%" }, "& td, & th": { border: "1px solid", p: 1 } }} />
    </Stack>
  );
}
