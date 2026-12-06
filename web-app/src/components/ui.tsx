import type { ReactNode } from "react";

import type { CitationOrUnverified, Severity } from "../../../mcp-server/src/auditor";
import type { CardStatus, EvidenceTarget } from "../evidence";
import { fieldLabel, type Lang, severityLabel, STRINGS } from "../i18n";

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

const CHIP_LINK =
  "cursor-pointer transition hover:bg-accent/15 hover:ring-1 hover:ring-accent/40 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none";

/**
 * "Clause 4.1 · Page 3 · file.pdf" (localised). With onJump it is a button that scrolls the
 * evidence panel to that clause.
 */
export function CitationChip({
  citation,
  lang,
  onJump,
}: {
  citation: CitationOrUnverified;
  lang: Lang;
  onJump?: (t: EvidenceTarget) => void;
}) {
  const t = STRINGS[lang];
  if (citation === "UNVERIFIED") {
    return (
      <span className="inline-flex items-center rounded-md border border-dashed border-warning/50 px-2 py-0.5 font-mono text-[11px] font-semibold text-warning">
        {t.unverified}
      </span>
    );
  }
  const body = (
    <>
      <strong className="font-semibold">
        {t.clause} {citation.clause_id}
      </strong>
      <span aria-hidden>·</span>
      <span>
        {t.page} {citation.page_number}
      </span>
      <span aria-hidden>·</span>
      <span className="text-ink-3">{citation.filename}</span>
    </>
  );
  const base = "inline-flex flex-wrap items-center gap-x-1.5 rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] text-accent-dark";
  if (!onJump) return <span className={base}>{body}</span>;
  return (
    <button
      type="button"
      title={t.showInDoc}
      aria-label={`${t.showInDoc}: ${t.clause} ${citation.clause_id}, ${t.page} ${citation.page_number}, ${citation.filename}`}
      onClick={() =>
        onJump({ filename: citation.filename, kind: "clause", key: citation.clause_id, page_number: citation.page_number })
      }
      className={`${base} ${CHIP_LINK}`}
    >
      {body}
      <LocateIcon />
    </button>
  );
}

/** "file.pdf · Page 2 · Valid until" for a value read from an applicant document. */
export function EvidenceChip({
  target,
  lang,
  onJump,
}: {
  target: EvidenceTarget;
  lang: Lang;
  onJump: (t: EvidenceTarget) => void;
}) {
  const t = STRINGS[lang];
  const label = `${target.filename} · ${t.page} ${target.page_number} · ${fieldLabel(lang, target.key)}`;
  return (
    <button
      type="button"
      title={t.showInDoc}
      aria-label={`${t.showInDoc}: ${label}`}
      onClick={() => onJump(target)}
      className={`inline-flex items-center gap-1.5 rounded-md bg-paper px-2 py-0.5 font-mono text-[11px] text-ink-2 ring-1 ring-line ring-inset ${CHIP_LINK}`}
    >
      {label}
      <LocateIcon />
    </button>
  );
}

function LocateIcon() {
  return (
    <svg aria-hidden viewBox="0 0 16 16" className="h-3 w-3 shrink-0 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 3H3v10h10v-3M9 2h5v5M14 2 7.5 8.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
