import { speechMaxBytes, speechMaxSeconds, speechMime } from "../../../../shared/speech";
import { ApiError } from "@/lib/api";

export function recorderOptions() {
  const safari = /iP(?:hone|ad|od)|Version\/[^ ]+ Safari\//.test(navigator.userAgent);
  const mp4 = ["audio/mp4;codecs=mp4a.40.2", "audio/mp4"];
  const opus = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus"];
  const preferred = (safari ? [...mp4, ...opus] : [...opus, ...mp4])
    .find(mime => MediaRecorder.isTypeSupported(mime));
  return { ...(preferred ? { mimeType: preferred } : {}), audioBitsPerSecond: 64_000 };
}

export function clipBlob(chunks: Blob[], recorderType: string) {
  const mime = speechMime(chunks.find(chunk => chunk.type)?.type || recorderType);
  if (!mime) throw new ApiError(400, "speech_format");
  const clip = new Blob(chunks, { type: mime });
  if (!clip.size) throw new ApiError(400, "speech_empty");
  if (clip.size > speechMaxBytes) throw new ApiError(413, "speech_too_large");
  return clip;
}

export async function pcmWave(clip: Blob, signal: AbortSignal) {
  if (typeof OfflineAudioContext === "undefined") throw new ApiError(400, "speech_format");
  const rate = 16000;
  let audio: AudioBuffer;
  try {
    audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await clip.arrayBuffer());
  } catch {
    throw new ApiError(400, "speech_format");
  }
  signal.throwIfAborted();
  if (audio.duration > speechMaxSeconds) throw new ApiError(413, "speech_duration");
  if (audio.duration < 0.15) throw new ApiError(400, "speech_empty");
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index));
  const bytes = new ArrayBuffer(44 + audio.length * 2);
  const view = new DataView(bytes);
  for (const [offset, marker] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]] as const) {
    for (let index = 0; index < marker.length; index++) view.setUint8(offset + index, marker.charCodeAt(index));
  }
  view.setUint32(4, bytes.byteLength - 8, true);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  view.setUint32(40, audio.length * 2, true);
  let audible = false;
  for (let index = 0; index < audio.length; index++) {
    let sample = 0;
    for (const channel of channels) sample += channel[index];
    sample = Math.max(-1, Math.min(1, sample / channels.length));
    audible ||= Math.abs(sample) >= 0.00015;
    view.setInt16(44 + index * 2, sample * (sample < 0 ? 32768 : 32767), true);
  }
  if (!audible) throw new ApiError(400, "speech_empty");
  return new Blob([bytes], { type: "audio/wav" });
}
