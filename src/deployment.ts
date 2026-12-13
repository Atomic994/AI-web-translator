declare const __TRANSSTACK_LOCAL__: boolean;
declare const __TRANSSTACK_PAGES__: boolean;

export const localEdition = __TRANSSTACK_LOCAL__;
export const pagesEdition = __TRANSSTACK_PAGES__;

export function siteAsset(path: string) {
  return `${import.meta.env.BASE_URL}${path}`;
}
