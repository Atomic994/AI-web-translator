declare const __TRANSSTACK_LOCAL__: boolean;
declare const __TRANSSTACK_PAGES__: boolean;
declare const __TRANSSTACK_VERSION__: string;

export const localEdition = __TRANSSTACK_LOCAL__;
export const pagesEdition = __TRANSSTACK_PAGES__;
export const appVersion = __TRANSSTACK_VERSION__;

export function siteAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path}`;
}
