export const MAX_DOCUMENT_CHARS = 60_000;
export const MAX_DOCUMENT_REQUESTS = 80;
export const MAX_TEXT_BYTES = 512 * 1024;
export const MAX_DOCX_BYTES = 5 * 1024 * 1024;
export const MAX_PDF_BYTES = 10 * 1024 * 1024;
export const MAX_PDF_PAGES = 40;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_OCR_IMAGE_BYTES = 4 * 1024 * 1024;
export const MAX_OCR_IMAGE_PIXELS = 12_000_000;
export const MAX_OCR_IMAGE_EDGE = 2200;
export const MAX_OCR_PAGE_CHARS = 20_000;
export const MAX_OCR_LANGUAGES = ["auto", "chn_eng", "eng", "deu", "fra"] as const;
const MAX_IMAGE_PIXELS = 12_000_000;
const MAX_IMAGE_EDGE = 6000;

export const ocrLanguages = [
  { id: "eng", name: "English" },
  { id: "chi_sim+eng", name: "简体中文 + English" },
  { id: "chi_tra+eng", name: "繁體中文 + English" },
  { id: "jpn+eng", name: "日本語 + English" },
  { id: "deu+eng", name: "Deutsch + English" },
  { id: "fra+eng", name: "Français + English" },
] as const;

export interface TextPart { text: string; translate: boolean }

export function splitDocument(value: string, chunkSize: number): TextPart[] {
  if (!Number.isInteger(chunkSize) || chunkSize < 1) throw new Error("invalid_chunk_limit");
  if ([...value].length > MAX_DOCUMENT_CHARS) throw new Error("document_too_long");
  const parts: TextPart[] = [];
  let requests = 0;
  function add(text: string, translate: boolean) {
    if (!text) return;
    if (translate && ++requests > MAX_DOCUMENT_REQUESTS) throw new Error("too_many_segments");
    const previous = parts.at(-1);
    if (!translate && previous && !previous.translate) previous.text += text;
    else parts.push({ text, translate });
  }
  const paragraphs = value.split(/((?:\r\n|\r(?!\n)|\n)(?:[\t ]*(?:\r\n|\r(?!\n)|\n))+)/);
  for (const paragraph of paragraphs) {
    const chars = [...paragraph];
    let start = 0;
    while (start < chars.length) {
      const space = start;
      while (start < chars.length && /\s/u.test(chars[start])) start++;
      add(chars.slice(space, start).join(""), false);
      if (start === chars.length) break;
      let end = Math.min(chars.length, start + chunkSize);
      if (end < chars.length && !/\s/u.test(chars[end])) {
        for (let boundary = end - 1; boundary > start + chunkSize / 2; boundary--) {
          if (/\s/u.test(chars[boundary])) {
            end = boundary;
            break;
          }
        }
      }
      while (end > start && /\s/u.test(chars[end - 1])) end--;
      add(chars.slice(start, end).join(""), true);
      start = end;
    }
  }
  return parts;
}

export interface ImageInfo { kind: "png" | "jpeg" | "webp"; width: number; height: number }

export function imageInfo(buffer: ArrayBuffer): ImageInfo {
  if (buffer.byteLength < 24 || buffer.byteLength > MAX_IMAGE_BYTES) throw new Error("invalid_image");
  const view = new DataView(buffer);
  const match = (offset: number, text: string) => offset + text.length <= view.byteLength &&
    Array.from(text, (char, index) => view.getUint8(offset + index) === char.charCodeAt(0)).every(Boolean);
  const info = (kind: ImageInfo["kind"], width: number, height: number): ImageInfo => {
    if (!width || !height || width > MAX_IMAGE_EDGE || height > MAX_IMAGE_EDGE || width * height > MAX_IMAGE_PIXELS) {
      throw new Error("image_dimensions");
    }
    return { kind, width, height };
  };
  if (view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a && match(12, "IHDR")) {
    if (view.getUint32(8) !== 13) throw new Error("invalid_image");
    for (let offset = 8; offset + 12 <= view.byteLength;) {
      if (match(offset + 4, "acTL")) throw new Error("animated_image");
      if (match(offset + 4, "IDAT")) break;
      offset += 12 + view.getUint32(offset);
    }
    return info("png", view.getUint32(16), view.getUint32(20));
  }
  if (match(4, "ftyp") && ["heic", "heix", "hevc", "hevx", "mif1", "msf1"].some(brand => match(8, brand))) {
    throw new Error("heic_image");
  }
  if (view.getUint16(0) === 0xffd8) {
    let offset = 2;
    while (offset + 8 < view.byteLength && view.getUint8(offset++) === 0xff) {
      while (offset < view.byteLength && view.getUint8(offset) === 0xff) offset++;
      if (offset + 8 > view.byteLength) break;
      const marker = view.getUint8(offset++);
      if (marker === 0xda || marker === 0xd9) break;
      const size = view.getUint16(offset);
      if (size < 2 || offset + size > view.byteLength) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && size >= 8) {
        return info("jpeg", view.getUint16(offset + 5), view.getUint16(offset + 3));
      }
      offset += size;
    }
  }
  if (match(0, "RIFF") && match(8, "WEBP") && view.getUint32(4, true) + 8 <= view.byteLength) {
    if (match(12, "VP8X") && view.byteLength >= 30 && view.getUint32(16, true) >= 10) {
      if (view.getUint8(20) & 0x02) throw new Error("animated_image");
      const uint24 = (offset: number) => view.getUint16(offset, true) + (view.getUint8(offset + 2) << 16);
      return info("webp", 1 + uint24(24), 1 + uint24(27));
    }
    if (match(12, "VP8L") && view.byteLength >= 25 && view.getUint8(20) === 0x2f) {
      const flags = view.getUint32(21, true);
      return info("webp", 1 + (flags & 0x3fff), 1 + ((flags >>> 14) & 0x3fff));
    }
    if (match(12, "VP8 ") && view.byteLength >= 30 && view.getUint8(23) === 0x9d && view.getUint16(24) === 0x012a) {
      return info("webp", view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
    }
  }
  throw new Error("invalid_image");
}
