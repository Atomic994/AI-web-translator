export const unsplashOrigin = "https://api.unsplash.com";
export const unsplashCdnOrigin = "https://images.unsplash.com";
export const unsplashKey = "fixture-unsplash-access-key";
export const unsplashId = "fixture-cover";
export const unsplashCollection = "fixture-collection";
export const browserAdminSession = "fixtureAdminSessionOnlyForBrowserTests00001";

export function fixturePhoto(id = unsplashId) {
  return { id, width: 1920, height: 2400,
    urls: { raw: `https://images.unsplash.com/photo-${id}?ixid=fixture-tracking&ixlib=fixture` },
    user: { name: "Fixture Photographer", links: { html: "https://unsplash.com/@fixture" } },
    links: { download_location: `${unsplashOrigin}/photos/${id}/download?ixid=fixture-tracking` } };
}

export function fixtureWebp(width = 1920, height = 2400) {
  const bytes = new Uint8Array(30);
  const text = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index++) bytes[offset + index] = value.charCodeAt(index);
  };
  text(0, "RIFF");
  new DataView(bytes.buffer).setUint32(4, 22, true);
  text(8, "WEBP");
  text(12, "VP8X");
  new DataView(bytes.buffer).setUint32(16, 10, true);
  const value = width - 1;
  bytes[24] = value & 255;
  bytes[25] = (value >>> 8) & 255;
  bytes[26] = (value >>> 16) & 255;
  const tall = height - 1;
  bytes[27] = tall & 255;
  bytes[28] = (tall >>> 8) & 255;
  bytes[29] = (tall >>> 16) & 255;
  return bytes;
}
