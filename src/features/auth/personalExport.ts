import { personalMaxBytes, personalMaxRows, type PersonalBundle } from "../../../shared/personalData.ts";

const recordSections = ["history", "vocabulary", "glossary"] as const;
const json = (data: PersonalBundle) => new Blob([JSON.stringify(data)], { type: "application/json;charset=utf-8" });

export function personalExportFiles(bundle: PersonalBundle): Blob[] {
  if (recordSections.every(section => bundle[section].length <= personalMaxRows)) {
    const file = json(bundle);
    if (file.size <= personalMaxBytes) return [file];
  }

  const empty: PersonalBundle = {
    ...bundle, history: [], vocabulary: [], glossary: [], preferences: undefined,
  };
  const emptySize = json(empty).size;
  const encoder = new TextEncoder();
  const files: Blob[] = [];

  function split<K extends typeof recordSections[number]>(section: K, records: PersonalBundle[K]) {
    let part: PersonalBundle[K][number][] = [];
    let size = emptySize;
    const save = () => files.push(json({ ...empty, [section]: part }));
    for (const record of records) {
      const bytes = encoder.encode(JSON.stringify(record)).length;
      if (part.length && (part.length >= personalMaxRows || size + bytes + 1 > personalMaxBytes)) {
        save();
        part = [];
        size = emptySize;
      }
      size += bytes + (part.length ? 1 : 0);
      part.push(record);
    }
    if (part.length) save();
  }

  for (const section of recordSections) split(section, bundle[section]);
  if (bundle.preferences) files.push(json({ ...empty, preferences: bundle.preferences }));
  return files.length ? files : [json(empty)];
}
