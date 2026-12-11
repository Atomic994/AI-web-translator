import { useOutletContext } from "react-router-dom";
import type { Palette } from "@/lib/appearance";
import type { Identity, Preferences } from "../../../shared/contracts";

export interface SessionContext {
  user: Identity;
  prefs: Preferences;
  save: (update: Partial<Preferences>, palette?: Palette) => Promise<void>;
  end: () => void;
  stageImage: (file: File) => void;
  takeImage: () => File | null;
  reloadSite: () => void;
}
export const useSession = () => useOutletContext<SessionContext>();
