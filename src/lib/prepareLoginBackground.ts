import { LOGIN_BACKGROUND_STANDARDS } from "../../shared/loginBackground";

export type LoginBackgroundImageErrorCode =
  | "custom_unsupported_type"
  | "custom_source_too_large"
  | "custom_invalid_image"
  | "custom_image_dimensions"
  | "custom_encoder_unavailable"
  | "custom_image_too_large";

export class LoginBackgroundImageError extends Error {
  readonly code: LoginBackgroundImageErrorCode;
  constructor(code: LoginBackgroundImageErrorCode) {
    super(code);
    this.code = code;
  }
}

export interface PreparedLoginBackground {
  blob: Blob;
  width: number;
  height: number;
  sourceWidth: number;
  sourceHeight: number;
}

function outputDimensions(width: number, height: number) {
  const edge = Math.max(width, height);
  if (edge <= LOGIN_BACKGROUND_STANDARDS.maxSavedEdge) return { width, height };
  const scale = LOGIN_BACKGROUND_STANDARDS.maxSavedEdge / edge;
  const outputWidth = width >= height ? LOGIN_BACKGROUND_STANDARDS.maxSavedEdge : Math.round(width * scale);
  const outputHeight = height > width ? LOGIN_BACKGROUND_STANDARDS.maxSavedEdge : Math.round(height * scale);
  return { width: outputWidth, height: outputHeight };
}

function encode(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/webp", quality));
}

export async function prepareCustomLoginBackground(file: File): Promise<PreparedLoginBackground> {
  if (!(LOGIN_BACKGROUND_STANDARDS.acceptedTypes as readonly string[]).includes(file.type)) {
    throw new LoginBackgroundImageError("custom_unsupported_type");
  }
  if (file.size > LOGIN_BACKGROUND_STANDARDS.maxSourceBytes) {
    throw new LoginBackgroundImageError("custom_source_too_large");
  }

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new LoginBackgroundImageError("custom_invalid_image");
  }
  try {
    const sourceWidth = bitmap.width;
    const sourceHeight = bitmap.height;
    const ratio = sourceWidth / sourceHeight;
    if (sourceWidth < LOGIN_BACKGROUND_STANDARDS.minWidth || sourceHeight < LOGIN_BACKGROUND_STANDARDS.minHeight
        || ratio < LOGIN_BACKGROUND_STANDARDS.minRatio || ratio > LOGIN_BACKGROUND_STANDARDS.maxRatio) {
      throw new LoginBackgroundImageError("custom_image_dimensions");
    }
    const dimensions = outputDimensions(sourceWidth, sourceHeight);
    const canvas = document.createElement("canvas");
    canvas.width = dimensions.width;
    canvas.height = dimensions.height;
    const context = canvas.getContext("2d", { alpha: true });
    if (!context) throw new LoginBackgroundImageError("custom_invalid_image");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(bitmap, 0, 0, dimensions.width, dimensions.height);

    let output: Blob | null = null;
    for (const quality of [0.88, 0.78, 0.68, 0.58, 0.48, 0.4]) {
      output = await encode(canvas, quality);
      if (!output) break;
      if (output.type !== "image/webp") throw new LoginBackgroundImageError("custom_encoder_unavailable");
      if (output.size <= LOGIN_BACKGROUND_STANDARDS.maxCachedBytes) {
        return { blob: output, width: dimensions.width, height: dimensions.height, sourceWidth, sourceHeight };
      }
    }
    if (output && output.type !== "image/webp") throw new LoginBackgroundImageError("custom_encoder_unavailable");
    throw new LoginBackgroundImageError("custom_image_too_large");
  } finally {
    bitmap.close();
  }
}

export async function loginBackgroundData(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 16_384) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16_384));
  }
  return btoa(binary);
}
