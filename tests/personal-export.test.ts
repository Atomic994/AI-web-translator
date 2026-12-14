import assert from "node:assert/strict";
import { test } from "node:test";
import { personalExportFiles } from "../src/features/auth/personalExport.ts";
import {
  personalBundle, personalBundleSchema, personalMaxBytes, personalMaxRows, type PersonalBundle,
} from "../shared/personalData.ts";

const historyRow: PersonalBundle["history"][number] = {
  source_text: "Synthetic translation", output_text: "合成译文", source_language: "en",
  detected_language: "en", target_language: "zh-CN", model_name: "Fixture", action_id: "builtin-translate",
  action_name: null, domain_id: "general", favorite: 1, saved_automatically: 1, created_at: 1, format: "text",
};

test("a normal personal export is still a single, compatible JSON file", async () => {
  const bundle = personalBundle({ history: [historyRow], vocabulary: [], glossary: [] });
  const files = personalExportFiles(bundle);
  assert.equal(files.length, 1);
  assert.deepEqual(JSON.parse(await files[0].text()), bundle);
});

test("an export with empty selected sections remains a valid single JSON file", async () => {
  const bundle = personalBundle({ history: [], vocabulary: [], glossary: [] });
  const files = personalExportFiles(bundle);
  assert.equal(files.length, 1);
  assert.deepEqual(JSON.parse(await files[0].text()), bundle);
});

test("large exports preserve every record and split at UTF-8 byte and row limits", async () => {
  const history = Array.from({ length: 32 }, (_, i) => ({
    ...historyRow, created_at: i, favorite: historyRow.favorite, output_text: "合成资料".repeat(25_000),
  }));
  const glossary = Array.from({ length: personalMaxRows + 1 }, (_, i) => ({
    source_lang: "en", target_lang: "zh-CN", source_term: `Term ${i}`, target_term: "示例", case_sensitive: 0 as const,
  }));
  const preferences = { uiLanguage: "zh-CN" } as const;
  const bundle = personalBundle({ history, vocabulary: [], glossary, preferences });
  const files = personalExportFiles(bundle);
  assert.equal(files.length, 5);
  const parts = await Promise.all(files.map(async file => {
    assert.ok(file.size <= personalMaxBytes);
    const parsed = personalBundleSchema.parse(JSON.parse(await file.text()));
    assert.equal(parsed.exportedAt, bundle.exportedAt);
    return parsed;
  }));
  assert.deepEqual(parts.flatMap(part => part.history), history);
  assert.deepEqual(parts.flatMap(part => part.glossary), glossary);
  assert.deepEqual(parts.flatMap(part => part.preferences ?? []), [preferences]);
});
