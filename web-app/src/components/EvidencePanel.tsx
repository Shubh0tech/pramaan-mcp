import { type DragEvent, useEffect, useRef, useState } from "react";

import type { AuditReport } from "../../../mcp-server/src/auditor";
import {
  buildDocumentCards,
  type DocumentCard,
  type EvidenceTarget,
  highlightParts,
  resolveTarget,
  type Snippet,
  snippetId,
} from "../evidence";
import { docTypeLabel, fieldLabel, formatValue, type Lang, parseErrorText, STRINGS } from "../i18n";
import { StatusBadge } from "./ui";

/** A request from the right panel to show one piece of evidence. nonce re-triggers repeat clicks. */
export interface FocusRequest {
  target: EvidenceTarget;
  nonce: number;
}

const FLASH_MS = 2000;

const DEMO_NAMES = new Set([
  "01_scheme_rules_nsp.pdf",
  "02_income_certificate.pdf",
  "03_marksheet_iitm.pdf",
  "04_domicile_cert.pdf",
]);

export function EvidencePanel({
  lang,
  report,
  pendingFiles,
  isDemo,
  onFiles,
  busy,
  focus,
}: {
  lang: Lang;
  report: AuditReport | null;
  pendingFiles: string[];
  isDemo: boolean;
  onFiles: (files: File[]) => void;
  busy: boolean;
  focus: FocusRequest | null;
}) {
  const t = STRINGS[lang];
  const cards: DocumentCard[] = report
    ? buildDocumentCards(report)
    : pendingFiles.map((f) => ({ filename: f, doc_type: null, page_count: null, status: "READ", snippets: [] }));
  const hasDocs = cards.length > 0;

  // Click-to-highlight: scroll the cited clause/field (or its card) into view and ring it for 2 s.
  const scroller = useRef<HTMLDivElement>(null);
  const [flash, setFlash] = useState<{ id: string; nonce: number } | null>(null);
  const cardsRef = useRef(cards);
  cardsRef.current = cards;
  useEffect(() => {
    if (!focus) return;
    const hit = resolveTarget(cardsRef.current, focus.target);
    if (!hit) return;
    const el = scroller.current?.querySelector<HTMLElement>(`[data-evidence-id="${CSS.escape(hit.id)}"]`);
    if (!el) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    // Clear first so a repeat click on the same citation restarts the 2-second ring.
    setFlash(null);
    const raf = requestAnimationFrame(() => setFlash({ id: hit.id, nonce: focus.nonce }));
    const timer = setTimeout(() => setFlash(null), FLASH_MS);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
    };
  }, [focus]);

  return (
    <div className="flex min-h-0 flex-col">
      <PanelHeading title={t.evidenceTitle} sub={t.evidenceSub} count={hasDocs ? cards.length : undefined} />
      <div ref={scroller} className="scroll-quiet -mr-4 min-h-0 flex-1 space-y-4 overflow-y-auto pt-1 pr-4 pb-10 pl-1">
        {cards.map((c, i) => (
          <DocCard
            key={c.filename}
            card={c}
            lang={lang}
            index={i}
            pending={!report}
            canOpen={isDemo && DEMO_NAMES.has(c.filename)}
            flash={flash}
          />
        ))}
        <Dropzone lang={lang} compact={hasDocs} onFiles={onFiles} disabled={busy} />
      </div>
    </div>
  );
}

export function PanelHeading({ title, sub, count }: { title: string; sub: string; count?: number }) {
  return (
    <div className="mb-6 flex items-end justify-between gap-4">
      <div>
        <h2 className="font-display text-[26px] leading-tight font-semibold text-ink">
          {title}
          {count !== undefined && <span className="ml-2 align-middle font-sans text-base font-medium text-ink-3">({count})</span>}
        </h2>
        <p className="mt-1 text-sm text-ink-3">{sub}</p>
      </div>
    </div>
  );
}

function DocCard({
  card,
  lang,
  index,
  pending,
  canOpen,
  flash,
}: {
  card: DocumentCard;
  lang: Lang;
  index: number;
  pending: boolean;
  canOpen: boolean;
  flash: { id: string; nonce: number } | null;
}) {
  const t = STRINGS[lang];
  const flaggedBorder =
    card.status === "CRITICAL" ? "border-critical/30" : card.status === "WARNING" ? "border-warning/30" : "border-line";
  const cardId = `doc|${card.filename}`;
  const cardFlash = flash?.id === cardId;
  return (
    <article
      data-evidence-id={cardId}
      className={`rise cite-target scroll-my-4 rounded-2xl border bg-paper p-5 ${flaggedBorder} ${cardFlash ? "cite-flash" : ""}`}
      style={{ animationDelay: `${index * 60}ms` }}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.12em] text-ink-3 uppercase">
            {card.doc_type ? docTypeLabel(lang, card.doc_type) : pending ? t.queued : t.unreadable}
            {card.page_count ? ` · ${card.page_count} ${t.pages}` : ""}
          </p>
          <h3 className="mt-1 truncate font-mono text-[14px] font-medium text-ink" title={card.filename}>
            {card.filename}
          </h3>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {canOpen && (
            <a
              href={
                import.meta.env.VITE_STATIC === "1"
                  ? `demo-files/${encodeURIComponent(card.filename)}`
                  : `/api/demo-files/${encodeURIComponent(card.filename)}`
              }
              target="_blank"
              rel="noreferrer"
              className="text-xs font-medium text-ink-3 underline decoration-line underline-offset-4 hover:text-accent"
            >
              {t.openPdf}
            </a>
          )}
          {pending ? <PendingBadge label={t.queued} /> : <StatusBadge status={card.status} lang={lang} />}
        </div>
      </header>

      {card.error && <p className="mt-3 text-sm text-warning">{parseErrorText(lang, card.errorType)}</p>}

      {card.snippets.length > 0 && (
        <ul className="mt-4 space-y-2.5">
          {card.snippets.map((s) => {
            const id = snippetId({ filename: card.filename, kind: s.kind, key: s.key, page_number: s.page_number });
            const on = flash?.id === id;
            return <SnippetRow key={id} id={id} s={s} lang={lang} flash={on} />;
          })}
        </ul>
      )}
    </article>
  );
}

function SnippetRow({ id, s, lang, flash }: { id: string; s: Snippet; lang: Lang; flash: boolean }) {
  const t = STRINGS[lang];
  const bar = !s.flagged ? "border-line" : s.severity === "CRITICAL" ? "border-critical" : "border-warning";
  const label =
    s.kind === "clause"
      ? `${t.clause} ${s.key} · ${t.page} ${s.page_number}`
      : `${t.page} ${s.page_number} · ${fieldLabel(lang, s.key)}`;
  return (
    <li
      data-evidence-id={id}
      className={`scroll-my-6 rounded-r-lg border-l-[3px] py-1.5 pr-2 pl-3.5 ${bar} cite-target ${s.flagged || flash ? "bg-wash" : ""} ${flash ? "cite-flash" : ""}`}
    >
      <p className={`font-mono text-[11px] font-semibold ${s.flagged ? "text-accent-dark" : "text-ink-3"}`}>
        {label}
        {s.kind === "clause" && (
          <span className="ml-2 rounded bg-ink/5 px-1.5 py-px font-sans text-[10px] font-medium tracking-wide text-ink-3">
            {t.verbatimQuote}
          </span>
        )}
      </p>
      {s.kind === "clause" ? (
        <p className="mt-0.5 text-[13.5px] leading-relaxed text-ink-2" lang="en">
          {highlightParts(s.text).map((p, i) =>
            p.hit && s.flagged ? (
              <mark key={i} className="rounded bg-accent/15 px-0.5 font-medium text-ink">
                {p.text}
              </mark>
            ) : (
              <span key={i}>{p.text}</span>
            ),
          )}
        </p>
      ) : (
        <p className={`mt-0.5 text-[15px] ${s.flagged ? "font-semibold text-ink" : "text-ink-2"}`}>
          {s.flagged ? (
            <mark className="rounded bg-accent/15 px-1 text-ink">{formatValue(s.key, s.value ?? null, lang)}</mark>
          ) : (
            formatValue(s.key, s.value ?? null, lang)
          )}
        </p>
      )}
    </li>
  );
}

function PendingBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-wash px-2.5 py-0.5 text-xs font-semibold text-ink-3 ring-1 ring-line ring-inset">
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" />
      {label}
    </span>
  );
}

function Dropzone({
  lang,
  compact,
  onFiles,
  disabled,
}: {
  lang: Lang;
  compact: boolean;
  onFiles: (f: File[]) => void;
  disabled: boolean;
}) {
  const t = STRINGS[lang];
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const take = (list: FileList | null) => {
    const pdfs = [...(list ?? [])].filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
    if (pdfs.length) onFiles(pdfs);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) take(e.dataTransfer.files);
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`group flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed text-center transition ${
        compact ? "gap-1 px-6 py-5" : "gap-3 px-8 py-16"
      } ${over ? "border-accent bg-accent-soft" : "border-line hover:border-accent/50 hover:bg-wash"} disabled:cursor-not-allowed disabled:opacity-60`}
    >
      <svg aria-hidden viewBox="0 0 24 24" className={`${compact ? "h-5 w-5" : "h-9 w-9"} text-accent`} fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className={`${compact ? "text-sm" : "text-lg"} font-semibold text-ink`}>{compact ? t.dropAgain : t.dropTitle}</span>
      {!compact && <span className="max-w-sm text-sm text-ink-3">{t.dropHint}</span>}
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        hidden
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
    </button>
  );
}
