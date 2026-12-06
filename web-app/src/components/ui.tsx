import type { ReactNode } from "react";

import type { CitationOrUnverified, Severity } from "../../../mcp-server/src/auditor";
import type { CardStatus } from "../evidence";
import { type Lang, severityLabel, STRINGS } from "../i18n";

const TONE: Record<CardStatus, string> = {
  CRITICAL: "bg-critical-soft text-critical ring-critical/20",
  WARNING: "bg-warning-soft text-warning ring-warning/20",
  PASS: "bg-pass-soft text-pass ring-pass/20",
  RULES: "bg-ink text-white ring-ink",
  READ: "bg-wash text-ink-2 ring-line",
  UNREADABLE: "bg-warning-soft text-warning ring-warning/20",
};

export function StatusBadge({ status, lang }: { status: CardStatus; lang: Lang }) {
  const t = STRINGS[lang];
  const label =
    status === "RULES"
      ? t.rulesSource
      : status === "READ"
        ? t.read
        : status === "UNREADABLE"
          ? t.unreadable
          : severityLabel(lang, status);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${TONE[status]}`}
    >
      {(status === "CRITICAL" || status === "WARNING" || status === "PASS") && <Dot severity={status} />}
      {label}
    </span>
  );
}

export function Dot({ severity }: { severity: Severity }) {
  const c = severity === "CRITICAL" ? "bg-critical" : severity === "WARNING" ? "bg-warning" : "bg-pass";
  return <span aria-hidden className={`inline-block h-1.5 w-1.5 rounded-full ${c}`} />;
}

export function CitationChip({ citation, lang }: { citation: CitationOrUnverified; lang: Lang }) {
  if (citation === "UNVERIFIED") {
    return (
      <span className="inline-flex items-center rounded-md border border-dashed border-warning/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-warning">
        {STRINGS[lang].unverified}
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent-dark">
      <strong className="font-semibold">Clause {citation.clause_id}</strong>
      <span aria-hidden>·</span>
      <span>Page {citation.page_number}</span>
      <span aria-hidden>·</span>
      <span className="text-ink-3">{citation.filename}</span>
    </span>
  );
}

export function Card({
  children,
  className = "",
  tone = "plain",
}: {
  children: ReactNode;
  className?: string;
  tone?: "plain" | "accent" | "wash";
}) {
  const t =
    tone === "accent"
      ? "border-accent/60 bg-paper shadow-[0_0_0_4px_rgb(200_90_50_/_0.08)]"
      : tone === "wash"
        ? "border-line bg-wash"
        : "border-line bg-paper";
  return <section className={`rise rounded-2xl border p-6 ${t} ${className}`}>{children}</section>;
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="mb-4 text-[11px] font-semibold tracking-[0.14em] text-ink-3 uppercase">{children}</h3>;
}

export function Spinner() {
  return (
    <span
      aria-hidden
      className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
    />
  );
}
