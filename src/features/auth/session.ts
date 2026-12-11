import { useOutletContext } from "react-router-dom";
import type { Identity, Preferences } from "../../../shared/contracts";

export interface SessionContext {
  user: Identity;
  prefs: Preferences;
  save: (update: Partial<Preferences>) => Promise<void>;
  end: () => void;
}
export const useSession = () => useOutletContext<SessionContext>();
