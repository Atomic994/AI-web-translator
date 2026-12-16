import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { label } from "@/i18n/ui";
import { humanError } from "@/lib/api";
import { personalRequest } from "@/lib/personalRequest";
import { localEdition } from "@/deployment";
import type { HistoryFilterOptions, HistoryItem } from "../../../shared/contracts";
import { builtinActions } from "../../../shared/learning";
import { LANGUAGES } from "@/constants/languages";

export default function HistoryPage({ favorites = false }: { favorites?: boolean }) {
  const { i18n, t } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const l = label;
  const navigate = useNavigate();
  const [items, setItems] = useState<HistoryItem[]>();
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [action, setAction] = useState("");
  const [model, setModel] = useState("");
  const [options, setOptions] = useState<HistoryFilterOptions>({ models: [], actions: [] });
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [filterError, setFilterError] = useState("");
  const filters = new URLSearchParams({ ...(favorites ? { favorite: "1" } : {}), q: query, source, target, action, model }).toString();

  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      personalRequest<HistoryItem[]>(`/history?${filters}&offset=${offset}`, { signal: request.signal }).then(setItems).catch(failure => {
        if (!request.signal.aborted) setError(humanError(failure, zh));
      });
    }, 180);
    return () => { request.abort(); window.clearTimeout(timer); };
  }, [filters, offset, revision, zh]);
  useEffect(() => {
    const request = new AbortController();
    personalRequest<HistoryFilterOptions>("/history/filters" + (favorites ? "?favorite=1" : ""), { signal: request.signal }).then(data => {
      if (request.signal.aborted) return;
      setOptions(data);
      setFilterError("");
    }).catch(failure => {
      if (!request.signal.aborted) setFilterError(humanError(failure, zh));
    });
    return () => request.abort();
  }, [favorites, revision, zh]);
  async function mutate(path: string, method: string, body?: unknown) {
    try {
      setError("");
      await personalRequest(path, { method, body });
      setRevision(value => value + 1);
    } catch (failure) { setError(humanError(failure, zh)); }
  }
  return <section className="page-stack">
    <h1>{favorites ? l("收藏", "Favorites") : l("历史记录", "History")}</h1>
    <div className="control-row">
      <input aria-label={l("搜索原文或译文", "Search source or translation")} placeholder={l("搜索原文或译文", "Search source or translation")} type="search"
        value={query} onChange={event => { setQuery(event.target.value); setOffset(0); }} />
      {[[source, setSource, l("源语言", "Source language")], [target, setTarget, l("目标语言", "Target language")]].map(([value, change, label]) =>
        <select key={String(label)} aria-label={String(label)} value={String(value)} onChange={event => { (change as typeof setSource)(event.target.value); setOffset(0); }}>
          <option value="">{String(label)}</option>
          {LANGUAGES.map(lang => <option key={lang.code} value={lang.code}>{t(lang.i18nKey, { defaultValue: lang.nativeName })}</option>)}
        </select>)}
      <select aria-label={l("筛选模型", "Filter by model")} value={model} onChange={event => { setModel(event.target.value); setOffset(0); }}>
        <option value="">{l("所有模型", "All models")}</option>
        {model && !options.models.some(item => item.id === model) && <option value={model}>{l("所选模型已无记录", "No records for selected model")}</option>}
        {options.models.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select>
      <select aria-label={l("筛选提示词模板", "Filter by prompt template")} value={action} onChange={event => { setAction(event.target.value); setOffset(0); }}>
        <option value="">{l("所有提示词模板", "All prompt templates")}</option>
        {action && !options.actions.some(item => item.id === action) && <option value={action}>{l("所选提示词模板已无记录", "No records for selected prompt template")}</option>}
        {options.actions.map(item => {
          const builtin = builtinActions.find(candidate => candidate.id === item.id);
          return <option key={item.id} value={item.id}>{builtin ? l(builtin.zh, builtin.name)
            : item.name ?? l("已删除的提示词模板", "Deleted prompt template") + " · " + item.id.slice(0, 8)}</option>;
        })}
      </select>
      {localEdition ? <Link className="button-link" to="/settings?section=data">{l("导出个人资料", "Export personal data")}</Link>
        : <a className="button-link" href={"/api/history/export?" + filters} download>{l("导出最近 100 条", "Export latest 100")}</a>}
      <button onClick={() => {
        if (window.confirm(favorites ? l("删除全部收藏及对应记录？", "Delete all favorites and their history entries?")
          : l("仅清空未收藏历史？", "Clear history entries that are not favorited?"))) {
          setOffset(0);
          void mutate("/history", "DELETE", { scope: favorites ? "favorites" : "history", confirm: true });
        }
      }}>{favorites ? l("清空收藏", "Clear favorites") : l("清空未收藏历史", "Clear unfavorited history")}</button>
    </div>
    {error && <p className="notice error" role="alert">{error}</p>}
    {filterError && <p className="notice error" role="alert">{filterError}</p>}
    {items?.length === 0 && <p className="muted">{l("暂无记录", "No entries")}</p>}
    {items?.map(item => <article className="surface history-item" key={item.id}>
      <div className="muted">{new Date(item.created_at).toLocaleString()} · {item.model_name} · {item.source_language} → {item.target_language}
        {item.action_name && <> · {item.action_name}</>}</div>
      <p dir="auto">{item.source_text}</p><p dir="auto">{item.output_text}</p>
      <div className="control-row">
        <button onClick={() => navigate("/", { state: { historyId: item.id } })}>{l("恢复", "Restore")}</button>
        <button onClick={() => void mutate("/history/" + item.id, "PATCH", { favorite: !item.favorite })}>
          {item.favorite ? l("取消收藏", "Unfavorite") : l("收藏", "Favorite")}</button>
        <button onClick={() => { if (window.confirm(l("删除此记录？", "Delete this entry?"))) void mutate("/history/" + item.id, "DELETE"); }}>
          {l("删除", "Delete")}</button>
      </div>
    </article>)}
    <div className="control-row">
      <button disabled={!offset} onClick={() => setOffset(value => Math.max(0, value - 30))}>{l("上一页", "Previous")}</button>
      <button disabled={items?.length !== 30} onClick={() => setOffset(value => value + 30)}>{l("下一页", "Next")}</button>
    </div>
  </section>;
}
