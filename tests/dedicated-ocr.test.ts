import assert from "node:assert/strict";
import { test } from "node:test";
import {
  azureReadFailure, baiduOcrFailure, buildDedicatedOcrRequest, dedicatedOcrFailureCode,
  dedicatedOcrProviders, executeDedicatedOcr, googleVisionFailure, googleVisionRequest, mistralOcrFailure,
  normalizeForOcrCompare, ocrProviderInfo, ocrSpaceFailure, OcrProviderError, paddleOcrFailure,
  parseAzureRead, parseBaidu, parseGoogleVision, parseMistral, parseOcrSpace, parsePaddle,
  providerFailureCode,
} from "../shared/dedicatedOcr.ts";

test("unified OCR catalog lists six distinct third-party providers", () => {
  assert.deepEqual([...dedicatedOcrProviders], ["google", "baidu", "paddle", "azure", "ocrspace", "mistral"]);
  assert.match(ocrProviderInfo.baidu.zhDescription, /PaddleOCR/);
  assert.equal(ocrProviderInfo.baidu.needsEndpoint, false);
  assert.equal(ocrProviderInfo.paddle.needsEndpoint, true);
  assert.equal(ocrProviderInfo.azure.needsEndpoint, true);
  assert.equal(ocrProviderInfo.azure.needsKey, true);
  assert.equal(ocrProviderInfo.mistral.needsKey, true);
});

test("Google Vision request maps OCR languages and parses structured paragraphs", () => {
  const request = googleVisionRequest("YWJj", "deu");
  assert.deepEqual(request.requests[0].image, { content: "YWJj" });
  assert.deepEqual(request.requests[0].features, [{ type: "DOCUMENT_TEXT_DETECTION", maxResults: 1 }]);
  assert.deepEqual(request.requests[0].imageContext, { languageHints: ["de"] });
  assert.equal(googleVisionRequest("YWJj", "auto").requests[0].imageContext, undefined);

  const paragraphs = parseGoogleVision({
    responses: [{
      fullTextAnnotation: {
        pages: [{
          blocks: [{
            paragraphs: [
              {
                boundingBox: { vertices: [{ x: 10, y: 20 }, { x: 110, y: 20 }, { x: 110, y: 50 }] },
                words: [
                  { confidence: 0.98, symbols: [{ text: "G" }, { text: "E" }, { text: "F" }, { text: "A" }, { text: "H" }, { text: "R" }] },
                  { confidence: 0.96, symbols: [{ text: "2" }, { text: "3" }, { text: "0" }, { text: "V" }] },
                ],
              },
              {
                words: [{ confidence: 0.55, symbols: [{ text: "?" }] }],
              },
            ],
          }],
        }],
      },
    }],
  });
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0].text, "GEFAHR 230V");
  assert.equal(paragraphs[0].confidence, 0.97);
  assert.deepEqual(paragraphs[0].bbox, { x: 10, y: 20, width: 100, height: 30 });
  assert.equal(paragraphs[0].uncertain, false);
  assert.equal(paragraphs[1].uncertain, true);

  assert.equal(googleVisionFailure({ responses: [{ error: { code: 400, message: "API key not valid" } }] })?.status, 400);
  assert.equal(dedicatedOcrFailureCode(400, "API key not valid"), "ocr_auth_failed");
  assert.equal(dedicatedOcrFailureCode(429, "Quota exceeded"), "ocr_upstream_limit");
});

test("Baidu OCR builds a Qianfan bearer form request and parses positioned lines", () => {
  const request = buildDedicatedOcrRequest({
    provider: "baidu", base64: "YWJj", language: "deu", key: "baidu-key",
  });
  assert.equal(request.url, "https://aip.baidubce.com/rest/2.0/ocr/v1/accurate");
  assert.equal(request.headers.Authorization, "Bearer baidu-key");
  assert.equal(request.headers["Content-Type"], "application/x-www-form-urlencoded");
  const form = new URLSearchParams(String(request.body));
  assert.equal(form.get("image"), "YWJj");
  assert.equal(form.get("language_type"), "GER");
  assert.equal(form.get("probability"), "true");
  assert.equal(form.get("detect_direction"), "true");

  const paragraphs = parseBaidu({
    words_result: [
      { words: "GEFAHR 230 V", probability: { average: 0.96 }, location: { left: 20, top: 30, width: 180, height: 24 } },
      { words: "Nur Fachpersonal", probability: { average: 0.91 }, location: { left: 20, top: 110, width: 210, height: 24 } },
    ],
  });
  assert.deepEqual(paragraphs.map(item => item.text), ["GEFAHR 230 V", "Nur Fachpersonal"]);
  assert.equal(paragraphs[0].confidence, 0.96);
  assert.deepEqual(paragraphs[0].bbox, { x: 20, y: 30, width: 180, height: 24 });
  assert.equal(baiduOcrFailure({ error_code: 110, error_msg: "Access token invalid" })?.status, 110);
  assert.equal(providerFailureCode("baidu", 200, { error_code: 110 }, "invalid token"), "ocr_auth_failed");
  assert.equal(providerFailureCode("baidu", 200, { error_code: 19 }, "quota"), "ocr_upstream_limit");
});

test("PaddleOCR parses pipeline and legacy response shapes and compares normalized text", () => {
  const pipeline = parsePaddle({
    result: {
      ocrResults: [{
        prunedResult: {
          rec_texts: ["PADDLE 230 V", "ZWEITE ZEILE"],
          rec_scores: [0.93, 0.68],
          rec_boxes: [[10, 20, 210, 50], [10, 120, 180, 145]],
        },
      }],
    },
  });
  assert.equal(pipeline.length, 2);
  assert.equal(pipeline[0].text, "PADDLE 230 V");
  assert.equal(pipeline[0].confidence, 0.93);
  assert.equal(pipeline[1].uncertain, true);

  const legacy = parsePaddle({
    status: "000",
    results: [[{ text: "LEGACY OCR", confidence: 0.88, text_region: [[5, 10], [150, 10], [150, 40], [5, 40]] }]],
  });
  assert.equal(legacy[0].text, "LEGACY OCR");
  assert.deepEqual(legacy[0].bbox, { x: 5, y: 10, width: 145, height: 30 });

  const request = buildDedicatedOcrRequest({
    provider: "paddle", base64: "YWJj", language: "eng", endpoint: "https://paddle.example.test/ocr", key: "paddle-key",
  });
  assert.equal(request.url, "https://paddle.example.test/ocr");
  assert.equal(request.headers.Authorization, "Bearer paddle-key");
  assert.deepEqual(JSON.parse(String(request.body)), { file: "YWJj", fileType: 1, visualize: false });

  assert.equal(paddleOcrFailure({ status: "400", msg: "bad image" })?.message, "bad image");
  assert.equal(paddleOcrFailure({ errorCode: 0, errorMsg: "Success" }), null);
  assert.equal(normalizeForOcrCompare([{ text: "230 V!" }]), normalizeForOcrCompare([{ text: "230V" }]));
  assert.notEqual(normalizeForOcrCompare([{ text: "230 V" }]), normalizeForOcrCompare([{ text: "320 V" }]));
});

test("Azure Read builds a binary request and parses polled analyzeResult lines", () => {
  const request = buildDedicatedOcrRequest({
    provider: "azure", base64: "YWJj", language: "fra", key: "azure-key",
    endpoint: "https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyze/",
  });
  assert.equal(request.url, "https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyze?language=fr");
  assert.equal(request.headers["Ocp-Apim-Subscription-Key"], "azure-key");
  assert.equal(request.headers["Content-Type"], "application/octet-stream");
  assert.deepEqual([...request.body as Uint8Array], [97, 98, 99]);

  const paragraphs = parseAzureRead({
    status: "succeeded",
    analyzeResult: {
      readResults: [{
        lines: [{
          text: "AZURE 230 V",
          boundingBox: [10, 20, 210, 20, 210, 50, 10, 50],
          words: [{ confidence: 0.98 }, { confidence: 0.96 }],
        }],
      }],
    },
  });
  assert.equal(paragraphs[0].text, "AZURE 230 V");
  assert.equal(paragraphs[0].confidence, 0.97);
  assert.deepEqual(paragraphs[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(azureReadFailure({ error: { code: "401", message: "Access denied" } })?.status, 401);
});

test("OCR.Space builds multipart Engine 3 requests and parses overlay coordinates", () => {
  const dataUrl = "data:image/png;base64,YWJj";
  const request = buildDedicatedOcrRequest({
    provider: "ocrspace", base64: "YWJj", dataUrl, language: "eng", key: "space-key",
  });
  assert.equal(request.url, "https://api.ocr.space/parse/image");
  assert.equal(request.headers.apikey, "space-key");
  assert.ok(request.body instanceof FormData);
  assert.equal(request.body.get("base64Image"), dataUrl);
  assert.equal(request.body.get("OCREngine"), "3");
  assert.equal(request.body.get("isOverlayRequired"), "true");

  const paragraphs = parseOcrSpace({
    OCRExitCode: 1,
    IsErroredOnProcessing: false,
    ParsedResults: [{
      TextOverlay: {
        Lines: [{
          LineText: "OCR.SPACE 230 V",
          Words: [
            { WordText: "OCR.SPACE", Left: 10, Top: 20, Width: 100, Height: 30 },
            { WordText: "230 V", Left: 110, Top: 20, Width: 100, Height: 30 },
          ],
        }],
      },
    }],
  });
  assert.equal(paragraphs[0].text, "OCR.SPACE 230 V");
  assert.deepEqual(paragraphs[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(ocrSpaceFailure({ OCRExitCode: 3, IsErroredOnProcessing: true, ErrorMessage: "Image is invalid" })?.status, 3);
  assert.equal(ocrSpaceFailure({ OCRExitCode: 1, IsErroredOnProcessing: false, ParsedResults: [] }), null);
});

test("Mistral OCR builds an image_url request and parses page markdown", () => {
  const dataUrl = "data:image/jpeg;base64,YWJj";
  const request = buildDedicatedOcrRequest({
    provider: "mistral", base64: "YWJj", dataUrl, language: "fra", key: "mistral-key",
  });
  assert.equal(request.url, "https://api.mistral.ai/v1/ocr");
  assert.equal(request.headers.Authorization, "Bearer mistral-key");
  const body = JSON.parse(String(request.body)) as {
    model: string; document: { type: string; image_url: string }; include_image_base64: boolean;
  };
  assert.equal(body.model, "mistral-ocr-latest");
  assert.deepEqual(body.document, { type: "image_url", image_url: dataUrl });
  assert.equal(body.include_image_base64, false);

  const paragraphs = parseMistral({ pages: [{ index: 0, markdown: "MISTRAL 230 V\n\nNur Fachpersonal" }] });
  assert.deepEqual(paragraphs.map(item => item.text), ["MISTRAL 230 V", "Nur Fachpersonal"]);
  assert.equal(mistralOcrFailure({ error: { code: "401", message: "Invalid API key" } })?.status, 401);
  assert.equal(mistralOcrFailure({ object: "error", code: "429", message: "Rate limit" })?.status, 429);
  assert.equal(mistralOcrFailure({ pages: [] }), null);
});

test("shared executor refuses redirects and polls Azure Read operations", async () => {
  const signal = new AbortController().signal;
  await assert.rejects(
    () => executeDedicatedOcr({
      provider: "google", base64: "YWJj", language: "eng", key: "key", signal,
      fetch: async () => new Response(null, { status: 302, headers: { Location: "https://unapproved.example/ocr" } }),
    }),
    (error: unknown) => error instanceof OcrProviderError && error.code === "ocr_upstream_error",
  );

  const requested: string[] = [];
  const validated: string[] = [];
  const paragraphs = await executeDedicatedOcr({
    provider: "azure", base64: "YWJj", language: "eng", key: "azure-key",
    endpoint: "https://demo.cognitiveservices.azure.com", signal, pollIntervalMs: 1,
    validate: url => validated.push(url.href),
    fetch: async (input, init) => {
      const url = String(input);
      requested.push(`${init?.method} ${url}`);
      if (init?.method === "POST") {
        return new Response(null, {
          status: 202,
          headers: { "Operation-Location": "https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyzeResults/op1" },
        });
      }
      return Response.json({
        status: "succeeded",
        analyzeResult: {
          readResults: [{ lines: [{ text: "AZURE POLL 230 V", words: [{ confidence: 0.99 }] }] }],
        },
      });
    },
  });
  assert.equal(paragraphs[0].text, "AZURE POLL 230 V");
  assert.deepEqual(requested, [
    "POST https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyze?language=en",
    "GET https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyzeResults/op1",
  ]);
  assert.deepEqual(validated, [
    "https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyze?language=en",
    "https://demo.cognitiveservices.azure.com/vision/v3.2/read/analyzeResults/op1",
  ]);
});
