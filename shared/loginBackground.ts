export const LOGIN_BACKGROUND_STANDARDS = {
  minWidth: 1200,
  minHeight: 1440,
  minRatio: 0.55,
  maxRatio: 1.3,
  maxSourceBytes: 20 * 1024 * 1024,
  maxCachedBytes: 720_000,
  maxSavedEdge: 2560,
  acceptedTypes: ["image/jpeg", "image/png", "image/webp"],
} as const;

export type LoginBackgroundMode = "local" | "custom" | "unsplash";
export type LoginPhotoSource = "custom" | "unsplash";

export interface LoginPhoto {
  id: string;
  imageUrl: string;
  width: number;
  height: number;
  source?: LoginPhotoSource;
  cacheId?: string;
  photographer?: string;
  photographerUrl?: string;
  unsplashUrl?: string;
}

export interface LoginPhotoCandidate extends LoginPhoto {
  cacheToken: string;
  cached?: LoginPhoto;
}

export interface PublicSite {
  name: string;
  registration: boolean;
  loginPhoto?: LoginPhoto;
  loginPhotos?: LoginPhoto[];
}

export interface LoginBackgroundSettings {
  revision: number;
  enabled: boolean;
  configured: boolean;
  collectionId: string;
  mode?: LoginBackgroundMode;
  photo?: LoginPhoto;
  photos?: LoginPhoto[];
}
