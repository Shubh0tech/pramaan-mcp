/** Turn an AuditReport into per-document evidence cards for the left panel. Pure, no React. */

import type { AuditReport, DocType, Finding, Severity } from "../../mcp-server/src/auditor";

export type CardStatus = Severity | "RULES" | "READ" | "UNREADABLE";

export interface Snippet {
  kind: "clause" | "field";
  page_number: number;
  /** clause id for clauses, field name for fields */
  key: string;
  text: string;
  /** Raw value for fields (formatted by the UI). */
  value?: string | number | null;
  /** True when a non-PASS finding relies on this snippet. */
  flagged: boolean;
  severity: Severity;
}

export interface DocumentCard {
  filename: string;
  doc_type: DocType | null;
  page_count: number | null;
  status: CardStatus;
  snippets: Snippet[];
  error?: string;
  /** Parser error type (EMPTY_PDF, CORRUPT_PDF, ...) so the UI can localise the reason. */
  errorType?: string;
}

/** What a citation on the right panel points at on the left panel. */
export interface EvidenceTarget {
  filename: string;
  kind: "clause" | "field";
  /** clause id or field name */
  key: string;
  page_number: number;
}

/** Stable DOM id for a snippet, shared by the citation (right) and the evidence (left). */
export function snippetId(t: EvidenceTarget): string {
  return `${t.filename}|${t.kind}|${t.key}|${t.page_number}`;
}

/**
 * Resolve a target to the most precise element that exists: the exact snippet if the card
 * shows it, otherwise the whole document card. null if the document is not on screen.
 */
export function resolveTarget(cards: DocumentCard[], t: EvidenceTarget): { id: string; exact: boolean } | null {
  const card = cards.find((c) => c.filename === t.filename);
  if (!card) return null;
  const hit = card.snippets.some((s) => s.kind === t.kind && s.key === t.key && s.page_number === t.page_number);
  return hit ? { id: snippetId(t), exact: true } : { id: `doc|${t.filename}`, exact: false };
}

const RANK: Record<Severity, number> = { PASS: 0, WARNING: 1, CRITICAL: 2 };
const worse = (a: Severity, b: Severity): Severity => (RANK[b] > RANK[a] ? b : a);

function upsert(list: Snippet[], s: Snippet) {
  const i = list.findIndex((x) => x.kind === s.kind && x.key === s.key && x.page_number === s.page_number);
  if (i === -1) list.push(s);
  else {
    list[i].flagged ||= s.flagged;
    list[i].severity = worse(list[i].severity, s.severity);
  }
}

export function buildDocumentCards(report: AuditReport): DocumentCard[] {
  const cards: DocumentCard[] = report.documents.map((d) => ({
    filename: d.filename,
    doc_type: d.doc_type,
    page_count: d.page_count,
    status: d.doc_type === "scheme_rules" ? "RULES" : "READ",
    snippets: [],
  }));
  const byName = new Map(cards.map((c) => [c.filename, c]));

  report.findings.forEach((f: Finding) => {
    const flagged = f.severity !== "PASS";
    if (f.rule_citation !== "UNVERIFIED") {
      const card = byName.get(f.rule_citation.filename);
      if (card) {
        upsert(card.snippets, {
          kind: "clause",
          page_number: f.rule_citation.page_number,
          key: f.rule_citation.clause_id,
          text: f.rule_citation.clause_text,
          flagged,
          severity: f.severity,
        });
      }
    }
    for (const ev of f.evidence) {
      const card = byName.get(ev.filename);
      if (!card) continue;
      // A consistent value (ev.flagged === false) is not this document's problem.
      const evFlagged = flagged && ev.flagged !== false;
      const sev: Severity = evFlagged ? f.severity : "PASS";
      upsert(card.snippets, {
        kind: "field",
        page_number: ev.page_number,
        key: ev.field,
        text: String(ev.value ?? ""),
        value: ev.value,
        flagged: evFlagged,
        severity: sev,
      });
      if (card.status !== "RULES") {
        card.status = card.status === "READ" ? sev : worse(card.status as Severity, sev);
      }
    }
  });

  for (const c of cards) {
    c.snippets.sort((a, b) =>
      a.kind === "clause" && b.kind === "clause"
        ? a.key.localeCompare(b.key, "en", { numeric: true })
        : a.page_number - b.page_number || a.key.localeCompare(b.key),
    );
  }

  for (const e of report.parse_errors) {
    cards.push({ filename: e.filename, doc_type: null, page_count: null, status: "UNREADABLE", snippets: [], error: e.message, errorType: e.type });
  }
  return cards;
}

/** Split text into plain / highlighted parts: dates, INR amounts and "N days". */
export function highlightParts(text: string): { text: string; hit: boolean }[] {
  const re = /(INR\s?[\d,]+|₹\s?[\d,]+|\d{4}-\d{2}-\d{2}|\d+\s+days|exactly|Initials, abbreviations or spelling variations)/g;
  const parts: { text: string; hit: boolean }[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index! > last) parts.push({ text: text.slice(last, m.index), hit: false });
    parts.push({ text: m[0], hit: true });
    last = m.index! + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last), hit: false });
  return parts;
}
