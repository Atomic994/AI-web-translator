import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { test } from "node:test";
import {
  aliyunOcrAuthorization, aliyunOcrFailure, azureReadFailure, baiduOcrFailure, buildDedicatedOcrRequest,
  customOcrFailure, dedicatedOcrFailureCode, dedicatedOcrProviders, executeDedicatedOcr, googleVisionFailure,
  googleVisionRequest, mathpixOcrFailure, mistralOcrFailure, normalizeForOcrCompare, normalizeOcrEndpoint,
  ocrProviderInfo, ocrSpaceFailure, OcrProviderError, paddleOcrFailure, parseAliyun, parseAzureRead, parseBaidu,
  parseCustom, parseGoogleVision, parseMathpix, parseMistral, parseOcrSpace, parsePaddle, parseTencent,
  parseTextIn, providerConfigReason, providerFailureCode, tencentOcrAuthorization, tencentOcrFailure,
  textinOcrFailure,
} from "../shared/dedicatedOcr.ts";

const sha256Hex = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const hmacSha256 = (key: string | Uint8Array, value: string) => createHmac("sha256", key).update(value).digest();

test("unified OCR catalog lists all supported providers and their required fields", () => {
  assert.deepEqual([...dedicatedOcrProviders], [
    "google", "baidu", "paddle", "tencent", "aliyun", "textin", "mathpix", "azure", "ocrspace", "mistral", "custom",
  ]);
  assert.equal(new Set(dedicatedOcrProviders).size, dedicatedOcrProviders.length);
  assert.match(ocrProviderInfo.baidu.zhDescription, /PaddleOCR/);
  assert.equal(ocrProviderInfo.baidu.needsEndpoint, false);
  assert.equal(ocrProviderInfo.paddle.zhName, "PaddleOCR");
  assert.equal(ocrProviderInfo.paddle.needsEndpoint, true);
  assert.match(ocrProviderInfo.paddle.zhDescription, /百度云|飞桨|PaddleX/);
  assert.equal(ocrProviderInfo.tencent.needsSecondaryKey, true);
  assert.equal(ocrProviderInfo.aliyun.needsSecondaryKey, true);
  assert.equal(ocrProviderInfo.textin.needsSecondaryKey, true);
  assert.equal(ocrProviderInfo.mathpix.needsSecondaryKey, true);
  assert.equal(ocrProviderInfo.custom.needsModel, true);
  assert.equal(ocrProviderInfo.azure.needsEndpoint, true);
  assert.equal(ocrProviderInfo.azure.needsKey, true);
  assert.equal(ocrProviderInfo.mistral.needsKey, true);
  assert.equal(providerConfigReason("mathpix", { key: "app-id" }), "ocr_key_missing");
  assert.equal(providerConfigReason("mathpix", { key: "app-id", secondaryKey: "app-key" }), null);
  assert.equal(providerConfigReason("custom", { endpoint: "http://localhost:1234/v1" }), "ocr_model_missing");
  assert.equal(providerConfigReason("custom", { endpoint: "http://localhost:1234/v1", model: "vision-model" }), null);
  assert.equal(normalizeOcrEndpoint("custom", "http://localhost:1234/v1/"), "http://localhost:1234/v1/chat/completions");
  assert.equal(
    normalizeOcrEndpoint("custom", "https://ocr.example.test/v1/chat/completions/"),
    "https://ocr.example.test/v1/chat/completions",
  );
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

test("Tencent Cloud and Alibaba Cloud sign requests and parse general OCR responses", () => {
  const tencent = buildDedicatedOcrRequest({
    provider: "tencent", base64: "YWJj", language: "fra", key: "AKIDTEST", secondaryKey: "SECRETTEST",
  });
  assert.equal(tencent.url, "https://ocr.tencentcloudapi.com/");
  assert.equal(tencent.headers["X-TC-Action"], "GeneralBasicOCR");
  assert.equal(tencent.headers["X-TC-Version"], "2018-11-19");
  assert.equal(tencent.headers["Content-Type"], "application/json; charset=utf-8");
  assert.equal(JSON.parse(String(tencent.body)).LanguageType, "fre");
  assert.match(
    tencent.headers.Authorization,
    /^TC3-HMAC-SHA256 Credential=AKIDTEST\/\d{4}-\d{2}-\d{2}\/ocr\/tc3_request, SignedHeaders=content-type;host, Signature=[0-9a-f]{64}$/u,
  );

  const tencentPayload = JSON.stringify({ ImageBase64: "YWJj", LanguageType: "fre" });
  const timestamp = 1_700_000_000;
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const canonicalHeaders = "content-type:application/json; charset=utf-8\nhost:ocr.tencentcloudapi.com\n";
  const canonicalRequest = `POST\n/\n\n${canonicalHeaders}\ncontent-type;host\n${sha256Hex(tencentPayload)}`;
  const scope = `${date}/ocr/tc3_request`;
  const stringToSign = `TC3-HMAC-SHA256\n${timestamp}\n${scope}\n${sha256Hex(canonicalRequest)}`;
  const secretDate = hmacSha256("TC3SECRETTEST", date);
  const secretService = hmacSha256(secretDate, "ocr");
  const secretSigning = hmacSha256(secretService, "tc3_request");
  const signature = createHmac("sha256", secretSigning).update(stringToSign).digest("hex");
  assert.equal(
    tencentOcrAuthorization("AKIDTEST", "SECRETTEST", tencentPayload, timestamp),
    `TC3-HMAC-SHA256 Credential=AKIDTEST/${scope}, SignedHeaders=content-type;host, Signature=${signature}`,
  );

  const tencentParsed = parseTencent({
    Response: {
      TextDetections: [
        { DetectedText: "TENCENT 230 V", Confidence: 96, Polygon: [10, 20, 210, 20, 210, 50, 10, 50] },
        { DetectedText: "ZWEITE ZEILE", Confidence: 55, ItemPolygon: { X: 10, Y: 110, Width: 150, Height: 24 } },
      ],
    },
  });
  assert.deepEqual(tencentParsed.map(item => item.text), ["TENCENT 230 V", "ZWEITE ZEILE"]);
  assert.equal(tencentParsed[0].confidence, 0.96);
  assert.deepEqual(tencentParsed[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(tencentParsed[1].uncertain, true);
  assert.match(
    tencentOcrFailure({ Response: { Error: { Code: "AuthFailure.SecretIdNotFound", Message: "bad id" } } })?.message ?? "",
    /AuthFailure/,
  );
  assert.equal(providerFailureCode("tencent", 200, {
    Response: { Error: { Code: "AuthFailure.SecretIdNotFound" } },
  }), "ocr_auth_failed");
  assert.equal(providerFailureCode("tencent", 200, {
    Response: { Error: { Code: "RequestLimitExceeded" } },
  }), "ocr_upstream_limit");
  assert.equal(tencentOcrFailure({ Response: { TextDetections: [] } }), null);

  const aliyun = buildDedicatedOcrRequest({
    provider: "aliyun", base64: "YWJj", language: "eng", key: "ALIYUNID", secondaryKey: "ALIYUNSECRET",
  });
  assert.equal(aliyun.url, "https://ocr-api.cn-hangzhou.aliyuncs.com/");
  assert.equal(aliyun.headers["x-acs-action"], "RecognizeGeneral");
  assert.equal(aliyun.headers["x-acs-version"], "2021-07-07");
  assert.equal(aliyun.headers["Content-Type"], "application/octet-stream");
  assert.deepEqual([...aliyun.body as Uint8Array], [97, 98, 99]);
  assert.equal(aliyun.headers["x-acs-content-sha256"], sha256Hex(new Uint8Array([97, 98, 99])));
  assert.match(
    aliyun.headers.Authorization,
    /^ACS3-HMAC-SHA256 Credential=ALIYUNID,SignedHeaders=content-type;host;x-acs-action;x-acs-content-sha256;x-acs-date;x-acs-signature-nonce;x-acs-version,Signature=[0-9a-f]{64}$/u,
  );

  const aliyunPayload = new Uint8Array([97, 98, 99]);
  const aliyunDate = "2026-01-02T03:04:05Z";
  const aliyunNonce = "nonce-fixture";
  const aliyunHash = sha256Hex(aliyunPayload);
  const aliyunHeaders = `content-type:application/octet-stream\nhost:ocr-api.cn-hangzhou.aliyuncs.com\n`
    + `x-acs-action:RecognizeGeneral\nx-acs-content-sha256:${aliyunHash}\nx-acs-date:${aliyunDate}\n`
    + `x-acs-signature-nonce:${aliyunNonce}\nx-acs-version:2021-07-07\n`;
  const aliyunSignedHeaders = "content-type;host;x-acs-action;x-acs-content-sha256;x-acs-date;x-acs-signature-nonce;x-acs-version";
  const aliyunCanonicalRequest = `POST\n/\n\n${aliyunHeaders}\n${aliyunSignedHeaders}\n${aliyunHash}`;
  const aliyunSignature = createHmac("sha256", "ALIYUNSECRET")
    .update(`ACS3-HMAC-SHA256\n${sha256Hex(aliyunCanonicalRequest)}`).digest("hex");
  assert.equal(
    aliyunOcrAuthorization("ALIYUNID", "ALIYUNSECRET", aliyunPayload, aliyunDate, aliyunNonce),
    `ACS3-HMAC-SHA256 Credential=ALIYUNID,SignedHeaders=${aliyunSignedHeaders},Signature=${aliyunSignature}`,
  );

  const aliyunParsed = parseAliyun({
    Data: JSON.stringify({
      prism_wordsInfo: [
        {
          word: "ALIYUN 230 V", prob: 95,
          pos: [{ x: 10, y: 20 }, { x: 210, y: 20 }, { x: 210, y: 50 }, { x: 10, y: 50 }],
        },
        {
          word: "ZWEITE ZEILE", prob: 60,
          pos: [{ x: 10, y: 110 }, { x: 160, y: 110 }, { x: 160, y: 134 }, { x: 10, y: 134 }],
        },
      ],
    }),
  });
  assert.deepEqual(aliyunParsed.map(item => item.text), ["ALIYUN 230 V", "ZWEITE ZEILE"]);
  assert.equal(aliyunParsed[0].confidence, 0.95);
  assert.deepEqual(aliyunParsed[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(aliyunParsed[1].uncertain, true);
  assert.match(aliyunOcrFailure({ Code: "InvalidAccessKeyId.NotFound", Message: "bad key" })?.message ?? "", /InvalidAccessKey/);
  assert.equal(providerFailureCode("aliyun", 400, { Code: "InvalidAccessKeyId.NotFound" }), "ocr_auth_failed");
  assert.equal(providerFailureCode("aliyun", 400, { Code: "InvalidImage" }), "ocr_image_rejected");
  assert.equal(aliyunOcrFailure({ Data: "{}" }), null);
});

test("TextIn and Mathpix build requests, parse line data and classify failures", () => {
  const textin = buildDedicatedOcrRequest({
    provider: "textin", base64: "YWJj", language: "deu", key: "ti-app", secondaryKey: "ti-secret",
  });
  assert.equal(textin.url, "https://api.textin.com/ai/service/v2/recognize");
  assert.equal(textin.headers["x-ti-app-id"], "ti-app");
  assert.equal(textin.headers["x-ti-secret-code"], "ti-secret");
  assert.equal(textin.headers["Content-Type"], "application/octet-stream");
  assert.deepEqual([...textin.body as Uint8Array], [97, 98, 99]);

  const textinParsed = parseTextIn({
    code: 200,
    result: {
      lines: [
        { text: "TEXTIN 230 V", score: 0.97, position: [10, 20, 210, 20, 210, 50, 10, 50] },
        { text: "ZEILE ZWEI", score: 0.61, position: [10, 110, 180, 110, 180, 134, 10, 134] },
      ],
    },
  });
  assert.deepEqual(textinParsed.map(item => item.text), ["TEXTIN 230 V", "ZEILE ZWEI"]);
  assert.equal(textinParsed[0].confidence, 0.97);
  assert.deepEqual(textinParsed[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(textinParsed[1].uncertain, true);
  assert.equal(textinOcrFailure({ code: 200 }), null);
  assert.equal(textinOcrFailure({ code: 40306, message: "limit" })?.status, 40306);
  assert.equal(providerFailureCode("textin", 200, { code: 40101 }), "ocr_auth_failed");
  assert.equal(providerFailureCode("textin", 200, { code: 40306 }), "ocr_upstream_limit");

  const dataUrl = "data:image/png;base64,YWJj";
  const mathpix = buildDedicatedOcrRequest({
    provider: "mathpix", base64: "YWJj", dataUrl, language: "eng", key: "mp-id", secondaryKey: "mp-key",
  });
  assert.equal(mathpix.url, "https://api.mathpix.com/v3/text");
  assert.equal(mathpix.headers.app_id, "mp-id");
  assert.equal(mathpix.headers.app_key, "mp-key");
  assert.deepEqual(JSON.parse(String(mathpix.body)), {
    src: dataUrl, formats: ["text"], include_line_data: true,
  });

  const mathpixParsed = parseMathpix({
    line_data: [
      { text: "MATHPIX 230 V", confidence: 0.94, cnt: [[10, 20], [210, 20], [210, 50], [10, 50]] },
      { text: "skipped", conversion_output: false },
      { text: "ZWEITE ZEILE", confidence: 0.6, cnt: [[10, 110], [160, 110], [160, 134], [10, 134]] },
    ],
  });
  assert.deepEqual(mathpixParsed.map(item => item.text), ["MATHPIX 230 V", "ZWEITE ZEILE"]);
  assert.equal(mathpixParsed[0].confidence, 0.94);
  assert.deepEqual(mathpixParsed[0].bbox, { x: 10, y: 20, width: 200, height: 30 });
  assert.equal(mathpixParsed[1].uncertain, true);
  assert.deepEqual(parseMathpix({ text: "Fallback\n\nSecond" }).map(item => item.text), ["Fallback", "Second"]);
  assert.match(
    mathpixOcrFailure({ error_info: { id: "invalid_auth", message: "Invalid app_key" } })?.message ?? "",
    /Invalid app_key/,
  );
  assert.equal(providerFailureCode("mathpix", 200, {
    error_info: { message: "Invalid app_key" },
  }, "Invalid app_key"), "ocr_auth_failed");
  assert.equal(mathpixOcrFailure({ text: "ok" }), null);
});

test("self-hosted OCR uses OpenAI-compatible chat completions and requires a model", () => {
  const request = buildDedicatedOcrRequest({
    provider: "custom", base64: "YWJj", dataUrl: "data:image/png;base64,YWJj", language: "eng",
    endpoint: "http://localhost:1234/v1", key: "local-key", model: "qwen2.5-vl",
  });
  assert.equal(request.url, "http://localhost:1234/v1/chat/completions");
  assert.equal(request.headers.Authorization, "Bearer local-key");
  const body = JSON.parse(String(request.body)) as {
    model: string; stream: boolean;
    messages: { role: string; content: unknown }[];
  };
  assert.equal(body.model, "qwen2.5-vl");
  assert.equal(body.stream, false);
  assert.deepEqual(
    (body.messages[1].content as { type: string; image_url: { url: string } }[])[1],
    { type: "image_url", image_url: { url: "data:image/png;base64,YWJj" } },
  );

  const noKey = buildDedicatedOcrRequest({
    provider: "custom", base64: "YWJj", language: "eng",
    endpoint: "http://localhost:1234/v1", model: "qwen2.5-vl",
  });
  assert.equal(noKey.headers.Authorization, undefined);
  assert.throws(
    () => buildDedicatedOcrRequest({
      provider: "custom", base64: "YWJj", language: "eng", endpoint: "http://localhost:1234/v1", model: "",
    }),
    (error: unknown) => error instanceof OcrProviderError && error.code === "ocr_model_missing",
  );

  const parsed = parseCustom({
    choices: [{
      message: {
        content: '```json\n{"paragraphs":[{"text":"LOCAL 230 V","uncertain":false},{"text":"[unclear]","uncertain":true}]}\n```',
      },
    }],
  });
  assert.deepEqual(parsed.map(item => [item.text, item.uncertain]), [["LOCAL 230 V", false], ["[unclear]", true]]);
  const plain = parseCustom({ choices: [{ message: { content: "LOCAL PLAIN" } }] });
  assert.equal(plain[0].text, "LOCAL PLAIN");
  assert.equal(plain[0].uncertain, true);
  assert.equal(customOcrFailure({ error: { message: "model not found", code: 404 } })?.status, 404);
  assert.equal(customOcrFailure({ choices: [] }), null);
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
