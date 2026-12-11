import { imageInfo, MAX_IMAGE_BYTES } from "../../../shared/fileLimits";

export interface Crop { left: number; top: number; right: number; bottom: number }
export const wholePhoto: Crop = { left: 0, top: 0, right: 0, bottom: 0 };

export async function decodePhoto(file: File) {
  if (!file.size || file.size > MAX_IMAGE_BYTES) throw new Error("file_size");
  const bytes = await file.arrayBuffer();
  const { kind } = imageInfo(bytes);
  return createImageBitmap(new Blob([bytes], { type: `image/${kind}` }), { imageOrientation: "from-image" });
}

export function drawPhoto(canvas: HTMLCanvasElement, bitmap: ImageBitmap, turns: number, crop: Crop, edge = Infinity) {
  const sideways = turns % 2 === 1;
  const width = sideways ? bitmap.height : bitmap.width;
  const height = sideways ? bitmap.width : bitmap.height;
  const scale = Math.min(1, edge / Math.max(width, height));
  const x = width * crop.left / 100;
  const y = height * crop.top / 100;
  canvas.width = Math.max(1, Math.round((width * (100 - crop.right) / 100 - x) * scale));
  canvas.height = Math.max(1, Math.round((height * (100 - crop.bottom) / 100 - y) * scale));
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new Error("invalid_image");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.scale(scale, scale);
  context.translate(width / 2 - x, height / 2 - y);
  context.rotate(turns * Math.PI / 2);
  context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
}
