import assert from "node:assert/strict";
import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { speechMaxBytes, speechMime } from "../shared/speech.ts";
import { Fault, type Runtime } from "../server/src/common.ts";
import { compatibleEndpoint, prepareSpeechRequest, transcribeSpeech, type SpeechAdapter } from "../server/src/speech-adapters.ts";
import { inspectSpeech, readSpeechBytes } from "../server/src/speech-audio.ts";

const wave = new Uint8Array(readFileSync("public/voice-test.wav"));
const adapter: SpeechAdapter = {
  provider: "compatible", endpoint: "https://asr.example/v1/audio/transcriptions", model: "test-model",
  key: null, secondary: null, languageHints: true, cantoneseHint: true, disableVendorLogging: false,
};

test("speech endpoints normalize versioned gateway paths once and refuse ambiguous or credential-bearing URLs", () => {
  for (const path of ["/v1", "/v1/", "/gateway/v1/audio/transcriptions/"]) {
    assert.equal(compatibleEndpoint("https://asr.example" + path).pathname, path.startsWith("/gateway") ?
      "/gateway/v1/audio/transcriptions" : "/v1/audio/transcriptions");
  }
  for (const input of ["https://asr.example/v1?secret=value", "https://user:pass@asr.example/v1",
    "https://asr.example/inference", "https://asr.example/v1/audio/transcriptions/audio/transcriptions",
    "https://asr.example%2fpath/v1", "https://asr.example/v1#fragment"]) {
    assert.throws(() => compatibleEndpoint(input), { message: "invalid_upstream" });
  }
  assert.equal(speechMime("audio/mp4;codecs=mp4a.40.2"), "audio/mp4");
  assert.equal(speechMime("video/mp4"), undefined);
});

test("speech validates compressed containers, duration, actual bytes and empty recordings", async () => {
  const signal = new AbortController().signal;
  for (const [name, mime] of [["english-fragmented.m4a", "audio/mp4"], ["english.webm", "audio/webm"], ["english.ogg", "audio/ogg"]] as const) {
    const recording = new Uint8Array(readFileSync("tests/fixtures/speech/" + name));
    const audio = await inspectSpeech(recording, mime, signal);
    assert.ok(audio.seconds > 1.5 && audio.seconds < 3);
    await assert.rejects(inspectSpeech(recording, "audio/wav", signal), { message: "speech_format" });
  }
  const dataStart = wave.findIndex((_, index) => Buffer.from(wave.subarray(index, index + 4)).toString() === "data") + 8;
  const silent = wave.slice();
  silent.fill(0, dataStart);
  await assert.rejects(inspectSpeech(silent, "audio/wav", signal), { message: "speech_empty" });
  const long = new Uint8Array(dataStart + 32_000 * 31);
  long.set(wave);
  const header = new DataView(long.buffer);
  header.setUint32(4, long.byteLength - 8, true);
  header.setUint32(dataStart - 4, long.byteLength - dataStart, true);
  await assert.rejects(inspectSpeech(long, "audio/wav", signal), { message: "speech_duration" });
  const body = new Response(new ArrayBuffer(speechMaxBytes + 1)).body;
  await assert.rejects(readSpeechBytes(body, speechMaxBytes, signal, new Fault(413, "speech_too_large")), { message: "speech_too_large" });
});

test("each P0 transcription adapter maps auth, audio, source hint and response independently", async () => {
  const audio = await inspectSpeech(wave, "audio/wav", new AbortController().signal);
  const cases = [
    { provider: "compatible", endpoint: adapter.endpoint, model: "local-model", field: "language", source: "yue", hint: "yue",
      key: null, result: { text: "  今晚你食唔食飯呀？ " }, language: undefined },
    { provider: "compatible", endpoint: "https://gateway.example/v1/audio/transcriptions", model: "gateway-model",
      field: "language", source: "zh-TW", hint: "zh", key: "synthetic-gateway-key",
      result: { text: "Says hello", language: "zh" }, language: "zh" },
    { provider: "openai", endpoint: "https://api.openai.com/v1/audio/transcriptions", model: "gpt-transcribe",
      field: "languages[]", source: "fr", hint: "fr", key: "test-openai", result: { text: "Bonjour", languages: [{ code: "fr" }] }, language: "fr" },
    { provider: "mistral", endpoint: "https://api.mistral.ai/v1/audio/transcriptions", model: "voxtral-mini-transcribe-3-0",
      field: "language", source: "de", hint: "de", key: "test-mistral", result: { text: "Guten Abend", language: "de" }, language: "de" },
    { provider: "elevenlabs", endpoint: "https://api.elevenlabs.io/v1/speech-to-text", model: "scribe_v3",
      field: "language_code", source: "yue", hint: "yue", key: "test-scribe",
      result: { text: "今晚食飯。", language_code: "yue", language_probability: 0.93 }, language: "yue" },
  ] as const;
  for (const item of cases) {
    const scribe = item.provider === "elevenlabs";
    let requests = 0;
    const runtime = {
      validateUpstream(url: URL) { assert.equal(url.origin, new URL(item.endpoint).origin); },
      async upstream(input: URL, options: RequestInit) {
        requests++;
        assert.equal(input.href, item.endpoint + (scribe ? "?enable_logging=false" : ""));
        assert.equal(options.redirect, "manual");
        const headers = new Headers(options.headers);
        assert.equal(headers.get(scribe ? "xi-api-key" : "authorization"), item.key ? scribe ? item.key : "Bearer " + item.key : null);
        const form = await new Response(options.body, { headers }).formData();
        assert.deepEqual(Array.from(form.keys()), ["file", scribe ? "model_id" : "model", item.field]);
        assert.equal(form.get(scribe ? "model_id" : "model"), item.model);
        assert.equal(form.get(item.field), item.hint);
        const upload = form.get("file") as File;
        assert.equal(upload.name, "recording.wav");
        assert.equal(upload.type, "audio/wav");
        assert.deepEqual(new Uint8Array(await upload.arrayBuffer()), wave);
        return Response.json(item.result);
      },
    } as unknown as Runtime;
    const result = await transcribeSpeech(runtime, { ...adapter, ...item, disableVendorLogging: scribe }, audio, item.source, new AbortController().signal);
    assert.equal(result.text, item.result.text.trim());
    assert.equal(result.language, item.language);
    assert.equal(requests, 1);
  }
  const defaults = await prepareSpeechRequest({ ...adapter, languageHints: false }, audio, "en");
  assert.deepEqual(Array.from((defaults.body as FormData).keys()), ["file", "model"]);
});

test("Tencent signs its native JSON and uses Cantonese engine without sending an audio URL", async () => {
  const audio = await inspectSpeech(wave, "audio/wav", new AbortController().signal);
  const config = { ...adapter, provider: "tencent", endpoint: "https://asr.tencentcloudapi.com/", key: "testId", secondary: "testSecret" } as const;
  const now = Date.UTC(2026, 11, 18, 4);
  const request = await prepareSpeechRequest(config, audio, "yue", now);
  const headers = new Headers(request.headers);
  const body = String(request.body);
  const parsed = JSON.parse(body);
  assert.equal(parsed.EngSerViceType, "16k_yue");
  assert.equal(parsed.VoiceFormat, "wav");
  assert.equal(parsed.DataLen, wave.length);
  assert.equal(parsed.Data, Buffer.from(wave).toString("base64"));
  assert.equal(parsed.SourceType, 1);
  assert.equal(parsed.Url, undefined);
  assert.equal(headers.get("X-TC-Action"), "SentenceRecognition");
  assert.equal(headers.get("X-TC-Version"), "2019-06-14");
  assert.equal(headers.get("X-TC-Timestamp"), String(now / 1000));
  const sha = (value: string) => createHash("sha256").update(value).digest("hex");
  const mac = (key: Buffer | string, value: string) => createHmac("sha256", key).update(value).digest();
  const prefix = "TC3-HMAC-SHA256";
  const canonical = ["POST", "/", "", "content-type:application/json; charset=utf-8\nhost:asr.tencentcloudapi.com\n",
    "content-type;host", sha(body)].join("\n");
  const date = "2026-12-18";
  const scope = date + "/asr/tc3_request";
  const signature = mac(mac(mac(mac("TC3testSecret", date), "asr"), "tc3_request"),
    [prefix, now / 1000, scope, sha(canonical)].join("\n")).toString("hex");
  assert.equal(headers.get("Authorization"), prefix + " Credential=testId/" + scope + ", SignedHeaders=content-type;host, Signature=" + signature);
  await assert.rejects(prepareSpeechRequest(config, audio, "auto"), { message: "speech_language_required" });
  const mock = (data: unknown) => ({ validateUpstream() {}, upstream: async () => Response.json(data) }) as unknown as Runtime;
  assert.deepEqual(await transcribeSpeech(mock({ Response: { Result: "測試" } }), config, audio, "yue", new AbortController().signal), { text: "測試" });
  await assert.rejects(transcribeSpeech(mock({ Response: { Error: { Code: "FailedOperation.UserHasNoAmount" } } }),
    config, audio, "yue", new AbortController().signal), { message: "speech_upstream_limit" });
});

test("upstream failures use bounded responses and are never retried", async () => {
  const signal = new AbortController().signal;
  const audio = await inspectSpeech(wave, "audio/wav", signal);
  for (const [status, code] of [[401, "speech_upstream_auth"], [429, "speech_upstream_limit"], [413, "speech_too_large"],
    [415, "speech_format"], [504, "speech_timeout"], [307, "speech_upstream_failed"]] as const) {
    let count = 0;
    const runtime = { validateUpstream() {}, upstream: async () => {
      count++;
      return new Response(null, { status });
    } } as unknown as Runtime;
    await assert.rejects(transcribeSpeech(runtime, adapter, audio, "auto", signal), { message: code });
    assert.equal(count, 1);
  }
});
