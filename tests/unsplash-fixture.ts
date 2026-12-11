export const unsplashOrigin = "https://api.unsplash.com";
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
