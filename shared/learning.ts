export const builtinActions = [
  { id: "builtin-translate", name: "Translate", zh: "翻译", format: "text" },
  { id: "builtin-polish", name: "Polish", zh: "润色", format: "text" },
  { id: "builtin-summarize", name: "Summarize", zh: "摘要", format: "markdown" },
  { id: "builtin-explain", name: "Explain", zh: "解释", format: "markdown" },
  { id: "builtin-code", name: "Explain code", zh: "解释代码", format: "markdown" },
  { id: "builtin-dictionary", name: "Dictionary", zh: "查词", format: "markdown" },
  { id: "builtin-memory-story", name: "Vocabulary story", zh: "生词记忆文章", format: "markdown" },
] as const;
export type BuiltinAction = typeof builtinActions[number]["id"];
export interface UserAction {
  id: string; name: string; instruction: string; format: "text" | "markdown"; model_id: string | null;
  sort_order: number; pinned: number; version: number;
}

export function csvCell(value: unknown) {
  let text = String(value ?? "");
  if (/^(?:[\s\uFEFF]*[=+@-]|[\t\r\n])/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function parseCsv(source: string) {
  const rows: string[][] = [];
  let fields: string[] = [];
  let value = "";
  let quoted = false;
  let quotedEnd = false;
  const text = source.replace(/^\uFEFF/, "");
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { value += '"'; index++; }
      else if (char === '"') { quoted = false; quotedEnd = true; }
      else value += char;
      continue;
    }
    if (char === "," || char === "\r" || char === "\n") {
      fields.push(value);
      value = "";
      quotedEnd = false;
      if (char !== ",") {
        rows.push(fields);
        fields = [];
        if (char === "\r" && text[index + 1] === "\n") index++;
      }
    } else if (char === '"' && !value && !quotedEnd) quoted = true;
    else if (quotedEnd || char === '"') throw new Error("invalid_csv");
    else value += char;
  }
  if (quoted) throw new Error("invalid_csv");
  if (fields.length || value || quotedEnd) rows.push([...fields, value]);
  return rows;
}
