import { useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

export default function SafeMarkdown({ children }: { children: string }) {
  const { i18n } = useTranslation();
  const zh = i18n.language?.startsWith("zh") ?? false;
  const [feedback, setFeedback] = useState("");
  return <div className="safe-markdown" dir="auto">
    <Markdown skipHtml disallowedElements={["img"]} remarkPlugins={[[remarkMath, { singleDollarTextMath: false }]]}
      rehypePlugins={[[rehypeKatex, { trust: false, strict: "error", maxExpand: 200, maxSize: 12 }]]} urlTransform={value => {
      try {
        const url = new URL(value);
        return ["http:", "https:"].includes(url.protocol) ? url.href : "";
      } catch { return ""; }
    }} components={{
      a: ({ children, href }) => href ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a> : <span>{children}</span>,
      pre: ({ children, node }) => {
        const code = node?.children[0];
        const value = code?.type === "element" && code.children[0]?.type === "text" ? code.children[0].value : "";
        return <div className="code-block"><pre>{children}</pre>
          <button type="button" onClick={() => void navigator.clipboard.writeText(value)
            .then(() => setFeedback(zh ? "已复制代码" : "Code copied"))
            .catch(() => setFeedback(zh ? "无法访问剪贴板" : "Clipboard unavailable"))}>{zh ? "复制代码" : "Copy code"}</button></div>;
      },
    }}>{children}</Markdown>
    {feedback && <p role="status">{feedback}</p>}
  </div>;
}
