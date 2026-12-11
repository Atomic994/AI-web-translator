export interface LoginPhoto {
  id: string;
  imageUrl: string;
  width: number;
  height: number;
  photographer: string;
  photographerUrl: string;
  unsplashUrl: string;
}

export interface PublicSite {
  name: string;
  registration: boolean;
  loginPhoto?: LoginPhoto;
}

export interface LoginBackgroundSettings {
  revision: number;
  enabled: boolean;
  configured: boolean;
  collectionId: string;
  photo?: LoginPhoto;
}
