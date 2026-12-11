import assert from "node:assert/strict";
import { test } from "node:test";
import { imageInfo, MAX_DOCUMENT_CHARS, splitDocument } from "../shared/fileLimits.ts";

test("splits long documents by Unicode character count and preserves all original separators", () => {
  const source = "  第一段 🐱 words\r\n\r\nsecond paragraph\n第三段  ";
  const parts = splitDocument(source, 5);
  assert.equal(parts.map(part => part.text).join(""), source);
  assert.ok(parts.filter(part => part.translate).every(part => [...part.text].length <= 5 && part.text.trim()));
  assert.throws(() => splitDocument("x".repeat(81), 1), /too_many_segments/);
  assert.throws(() => splitDocument("x".repeat(MAX_DOCUMENT_CHARS + 1), 2500), /document_too_long/);
});

test("checks dimensions from file headers before decoding images", () => {
  const png = new ArrayBuffer(24);
  const header = new DataView(png);
  header.setUint32(0, 0x89504e47);
  header.setUint32(4, 0x0d0a1a0a);
  header.setUint32(8, 13);
  header.setUint32(12, 0x49484452);
  header.setUint32(16, 2400);
  header.setUint32(20, 1500);
  assert.deepEqual(imageInfo(png), { kind: "png", width: 2400, height: 1500 });
  header.setUint32(20, 5200);
  assert.throws(() => imageInfo(png), /image_dimensions/);
  assert.throws(() => imageInfo(new ArrayBuffer(24)), /invalid_image/);
});
