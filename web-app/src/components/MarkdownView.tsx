import type { ReactNode } from "react";

/**
 * Minimal, safe Markdown renderer for the affidavit draft (headings, bold, quotes, lists, rules).
 * Builds React nodes, never raw HTML, so document text cannot inject markup.
 */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-semibold text-ink">
        {part.slice(2, -2)}
      </strong>
    ) : (
      part
    ),
  );
}

export function MarkdownView({ source }: { source: string }) {
  const out: ReactNode[] = [];
  const lines = source.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    if (line.startsWith("# ")) {
      out.push(<h4 key={i} className="font-display text-lg font-semibold text-ink">{inline(line.slice(2))}</h4>);
    } else if (line.startsWith("## ")) {
      out.push(<h5 key={i} className="pt-2 text-[13px] font-semibold tracking-wide text-ink uppercase">{inline(line.slice(3))}</h5>);
    } else if (line.startsWith(">")) {
      const quote: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) quote.push(lines[i++].replace(/^>\s?/, ""));
      i--;
      out.push(
        <p key={i} className="rounded-lg bg-warning-soft px-3 py-2 text-[12.5px] text-warning">
          {quote.join(" ")}
        </p>,
      );
    } else if (line.trim() === "---") {
      out.push(<hr key={i} className="border-line" />);
    } else if (/^\s+- /.test(line)) {
      out.push(<p key={i} className="pl-8 text-ink-2">• {inline(line.replace(/^\s+- /, ""))}</p>);
    } else if (/^\d+\. /.test(line)) {
      out.push(<p key={i} className="pl-4 -indent-4 text-ink-2">{inline(line)}</p>);
    } else {
      out.push(<p key={i} className="text-ink-2">{inline(line)}</p>);
    }
  }
  return <div className="space-y-2.5 text-[13.5px] leading-relaxed">{out}</div>;
}
