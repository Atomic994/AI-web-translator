import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Translator from "@/features/translate/components/Translator";
import { humanError } from "@/lib/api";
import { personalRequest } from "@/lib/personalRequest";
import type { HistoryItem } from "../../../shared/contracts";
import { label } from "@/i18n/ui";

function Restore({ id }: { id: string }) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const [item, setItem] = useState<HistoryItem>();
  const [error, setError] = useState("");
  useEffect(() => {
    const request = new AbortController();
    personalRequest<HistoryItem>("/history/" + encodeURIComponent(id), { signal: request.signal }).then(setItem).catch(failure => {
      if (!request.signal.aborted) setError(humanError(failure, zh));
    });
    return () => request.abort();
  }, [id, zh]);
  if (error) return <><p role="alert" className="notice error">{error}</p><Translator /></>;
  return item ? <Translator restored={item} /> : <p role="status">{label("正在恢复…", "Restoring…")}</p>;
}
export default function HomePage() {
  const location = useLocation();
  const id = (location.state as { historyId?: string } | null)?.historyId;
  return id ? <Restore key={id} id={id} /> : <Translator />;
}
