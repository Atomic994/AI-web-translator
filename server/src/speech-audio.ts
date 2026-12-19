import { BufferSource, EncodedPacketSink, Input, MP4, OGG, WAVE, WEBM } from "mediabunny";
import { speechMaxSeconds, type SpeechMime } from "../../shared/speech.ts";
import { Fault } from "./common.ts";

const formats = {
  "audio/mp4": { container: MP4, codec: "aac", extension: "m4a" },
  "audio/webm": { container: WEBM, codec: "opus", extension: "webm" },
  "audio/ogg": { container: OGG, codec: "opus", extension: "ogg" },
  "audio/wav": { container: WAVE, codec: "pcm-s16", extension: "wav" },
} as const;

function opusSeconds(packet: Uint8Array) {
  if (!packet.length) throw new Fault(400, "speech_format");
  const toc = packet[0];
  const config = toc >> 3;
  const frameMs = config < 12 ? [10, 20, 40, 60][config % 4]
    : config < 16 ? [10, 20][config % 2] : [2.5, 5, 10, 20][config % 4];
  const layout = toc & 3;
  const frames = layout === 3 ? (packet[1] ?? 0) & 63 : layout === 0 ? 1 : 2;
  const milliseconds = frameMs * frames;
  if (!milliseconds || milliseconds > 120) throw new Fault(400, "speech_format");
  return milliseconds / 1000;
}

export async function readSpeechBytes(stream: ReadableStream<Uint8Array> | null, limit: number, signal: AbortSignal, overflow: Fault) {
  const reader = stream?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    signal.throwIfAborted();
    for (;;) {
      const part = await reader.read();
      signal.throwIfAborted();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > limit) { cancel(); throw overflow; }
      chunks.push(part.value);
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return bytes;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

export async function inspectSpeech(bytes: Uint8Array<ArrayBuffer>, mime: SpeechMime, signal: AbortSignal) {
  const { container, codec, extension } = formats[mime];
  if (!bytes.length) throw new Fault(400, "speech_empty");
  const input = new Input({ source: new BufferSource(bytes), formats: [container] });
  try {
    if (await input.getFormat() !== container) throw new Fault(400, "speech_format");
    const tracks = await input.getTracks();
    if (tracks.length !== 1 || !tracks[0].isAudioTrack() || await tracks[0].getCodec() !== codec) {
      throw new Fault(400, "speech_format");
    }
    const track = tracks[0];
    if (codec === "aac" && await track.getCodecParameterString() !== "mp4a.40.2") throw new Fault(400, "speech_format");
    const [rate, channels] = await Promise.all([track.getSampleRate(), track.getNumberOfChannels()]);
    if (!Number.isInteger(rate) || rate < 8000 || rate > 96000 || (channels !== 1 && channels !== 2)) {
      throw new Fault(400, "speech_format");
    }
    let earliest = Infinity;
    let latest = -Infinity;
    let total = 0;
    let count = 0;
    let pcmAudible = false;
    for await (const packet of new EncodedPacketSink(track).packets()) {
      signal.throwIfAborted();
      let duration = packet.duration;
      if (codec === "pcm-s16") {
        if (packet.data.length % (channels * 2)) throw new Fault(400, "speech_format");
        duration = packet.data.length / (rate * channels * 2);
        pcmAudible ||= packet.data.some(value => value !== 0);
      }
      if (codec === "aac") {
        // Bound AAC-LC time even if the file's sample tables understate it.
        duration = Math.max(duration, 1024 / rate);
      }
      if (codec === "opus") duration = Math.max(duration, opusSeconds(packet.data));
      if (!packet.data.length || !Number.isFinite(packet.timestamp) || !Number.isFinite(duration) || duration <= 0) {
        throw new Fault(400, "speech_format");
      }
      earliest = Math.min(earliest, packet.timestamp);
      latest = Math.max(latest, packet.timestamp + duration);
      total += duration;
      if (++count > 12_000 || Math.max(total, latest - earliest) > speechMaxSeconds + 0.001) {
        throw new Fault(413, "speech_duration");
      }
    }
    if (total < 0.15 || (codec === "pcm-s16" && !pcmAudible)) throw new Fault(400, "speech_empty");
    return { bytes, mime, filename: "recording." + extension, seconds: Math.max(total, latest - earliest), rate, channels };
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof Fault) throw error;
    throw new Fault(400, "speech_format");
  } finally {
    input.dispose();
  }
}

export type SpeechAudio = Awaited<ReturnType<typeof inspectSpeech>>;
