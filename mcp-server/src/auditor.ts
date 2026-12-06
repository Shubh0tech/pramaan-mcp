/**
 * Pramaan deterministic auditor.
 *
 * Pure functions only: no I/O, no clock reads, no randomness. Every rule threshold is read
 * from the scheme PDF's own clause text when that clause exists; when it does not, the
 * citation is "UNVERIFIED" and a documented default is used and flagged.
 */

// ------------------------------------------------------------------ parser types

export interface Clause {
  clause_id: string;
  text: string;
}

export interface ExtractedFields {
  name: string | null;
  income_inr: number | null;
  expiry_date: string | null;
  expiry_date_raw: string | null;
  cgpa: number | null;
  state: string | null;
  clauses: Clause[];
}

export interface ParsedPage {
  filename: string;
  page_number: number;
  raw_text: string;
  extracted_fields: ExtractedFields;
}

export type DocType =
  | "scheme_rules"
  | "income_certificate"
  | "marksheet"
  | "domicile_certificate"
  | "unknown";

export interface ParsedDocument {
  filename: string;
  page_count: number;
  doc_type: DocType;
  pages: ParsedPage[];
}

export interface ParseError {
  type: string;
  filename: string;
  message: string;
}

export interface ParseBundle {
  documents: ParsedDocument[];
  errors: ParseError[];
}

// ------------------------------------------------------------------ report types

export type Severity = "CRITICAL" | "WARNING" | "PASS";

export const UNVERIFIED = "UNVERIFIED" as const;

export interface Citation {
  filename: string;
  page_number: number;
  clause_id: string;
  /** Verbatim clause text as extracted from the PDF. */
  clause_text: string;
}

export type CitationOrUnverified = Citation | typeof UNVERIFIED;

/** Where in an applicant document a value was read. */
export interface Evidence {
  filename: string;
  page_number: number;
  field: keyof Omit<ExtractedFields, "clauses">;
  value: string | number | null;
  /** false when this value is consistent and the problem lies in another document. */
  flagged?: boolean;
}

export type CheckName =
  | "INCOME_SLAB"
  | "EXPIRY_BUFFER"
  | "NAME_CONSISTENCY"
  | "MERIT_CGPA"
  | "DOCUMENT_PRESENCE";

export interface Finding {
  check: CheckName;
  code: string;
  severity: Severity;
  message: string;
  rule_citation: CitationOrUnverified;
  evidence: Evidence[];
  requires_elicitation: boolean;
  /** Code-computed values behind the message, so UIs can localise without redoing any math. */
  params?: Record<string, string | number | string[] | null>;
}

export type Verdict = "READY" | "NEEDS_REVIEW" | "REJECTION_RISK";

export interface AuditReport {
  cutoff_date: string;
  verdict: Verdict;
  severity: Severity;
  requires_elicitation: boolean;
  findings: Finding[];
  /** Every distinct applicant name seen in the bundle, with where it was read. */
  names_found: Evidence[];
  /** A suggestion only (marksheet name first). A human must confirm it via elicitation. */
  canonical_name_suggestion: string | null;
  rules: SchemeRules;
  documents: { filename: string; doc_type: DocType; page_count: number }[];
  parse_errors: ParseError[];
}

// ------------------------------------------------------------------ constants

export const DEFAULT_CUTOFF = "2026-12-10";
export const DEFAULT_MIN_DAYS = 30;
export const DEFAULT_INCOME_LIMIT_INR = 250_000;
export const DEFAULT_MIN_CGPA = 6.0;

export const CLAUSE_INCOME = "2.1";
export const CLAUSE_VALIDITY = "3.2";
export const CLAUSE_DOMICILE = "3.3";
export const CLAUSE_NAME = "4.1";
export const CLAUSE_MERIT = "5.1";

// ------------------------------------------------------------------ citations

/** Find a clause by exact id in a parsed scheme PDF. Never fabricates: missing -> UNVERIFIED. */
export function citeSchemeClause(
  scheme: ParsedDocument | undefined,
  clauseId: string,
): CitationOrUnverified {
  if (!scheme) return UNVERIFIED;
  for (const page of scheme.pages) {
    const clause = page.extracted_fields.clauses.find((c) => c.clause_id === clauseId);
    if (clause && clause.text.trim()) {
      return {
        filename: page.filename,
        page_number: page.page_number,
        clause_id: clause.clause_id,
        clause_text: clause.text,
      };
    }
  }
  return UNVERIFIED;
}

export function formatCitation(c: CitationOrUnverified): string {
  return c === UNVERIFIED ? UNVERIFIED : `${c.filename}, Page ${c.page_number}, Clause ${c.clause_id}`;
}

// ------------------------------------------------------------------ rule extraction

export interface SchemeRules {
  income_limit_inr: number;
  min_validity_days: number;
  cutoff_date: string;
  min_cgpa: number;
  /** Which values were read from the scheme PDF (true) vs fell back to defaults (false). */
  from_document: {
    income_limit_inr: boolean;
    min_validity_days: boolean;
    cutoff_date: boolean;
    min_cgpa: boolean;
  };
}

function textOf(c: CitationOrUnverified): string | null {
  return c === UNVERIFIED ? null : c.clause_text;
}

export function deriveSchemeRules(scheme: ParsedDocument | undefined): SchemeRules {
  const income = textOf(citeSchemeClause(scheme, CLAUSE_INCOME))?.match(/INR\s*([\d,]+)/i);
  const validity = textOf(citeSchemeClause(scheme, CLAUSE_VALIDITY));
  const days = validity?.match(/at least\s+(\d+)\s+days/i);
  const cutoff = validity?.match(/(\d{4}-\d{2}-\d{2})/);
  const cgpa = textOf(citeSchemeClause(scheme, CLAUSE_MERIT))?.match(/CGPA of\s+(\d+(?:\.\d+)?)/i);
  const incomeVal = income ? Number(income[1].replace(/,/g, "")) : NaN;
  const cutoffOk = cutoff ? parseIsoDate(cutoff[1]) !== null : false;
  return {
    income_limit_inr: Number.isFinite(incomeVal) ? incomeVal : DEFAULT_INCOME_LIMIT_INR,
    min_validity_days: days ? Number(days[1]) : DEFAULT_MIN_DAYS,
    cutoff_date: cutoff && cutoffOk ? cutoff[1] : DEFAULT_CUTOFF,
    min_cgpa: cgpa ? Number(cgpa[1]) : DEFAULT_MIN_CGPA,
    from_document: {
      income_limit_inr: Number.isFinite(incomeVal),
      min_validity_days: Boolean(days),
      cutoff_date: cutoffOk,
      min_cgpa: Boolean(cgpa),
    },
  };
}

// ------------------------------------------------------------------ income slab

export interface IncomeSlabResult {
  severity: Severity;
  code: "INCOME_WITHIN_LIMIT" | "INCOME_EXCEEDS_LIMIT" | "INCOME_MISSING";
  income_inr: number | null;
  limit_inr: number;
  /** limit - income; negative means over the limit. */
  margin_inr: number | null;
}

/** Income must NOT exceed the limit: equal to the limit passes, one rupee over fails. */
export function checkIncomeSlab(
  incomeInr: number | null | undefined,
  limitInr: number = DEFAULT_INCOME_LIMIT_INR,
): IncomeSlabResult {
  if (incomeInr === null || incomeInr === undefined || !Number.isFinite(incomeInr) || incomeInr < 0) {
    return { severity: "WARNING", code: "INCOME_MISSING", income_inr: null, limit_inr: limitInr, margin_inr: null };
  }
  const margin = limitInr - incomeInr;
  return margin >= 0
    ? { severity: "PASS", code: "INCOME_WITHIN_LIMIT", income_inr: incomeInr, limit_inr: limitInr, margin_inr: margin }
    : { severity: "CRITICAL", code: "INCOME_EXCEEDS_LIMIT", income_inr: incomeInr, limit_inr: limitInr, margin_inr: margin };
}

// ------------------------------------------------------------------ expiry buffer

const DAY_MS = 86_400_000;

/** Strict YYYY-MM-DD -> UTC epoch ms, or null (rejects 2026-02-30 etc). */
export function parseIsoDate(s: string | null | undefined): number | null {
  if (typeof s !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const t = Date.UTC(y, mo - 1, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return null;
  return t;
}

export function addDays(iso: string, days: number): string {
  const t = parseIsoDate(iso);
  if (t === null) throw new Error(`Invalid ISO date: ${iso}`);
  return new Date(t + days * DAY_MS).toISOString().slice(0, 10);
}

export interface ExpiryResult {
  severity: Severity;
  code: "VALID" | "NEAR_EXPIRY" | "EXPIRED" | "DATE_MISSING" | "DATE_MALFORMED";
  expiry_date: string | null;
  cutoff_date: string;
  min_days: number;
  /** Days the certificate stays valid after the cutoff (negative = expired before cutoff). */
  days_beyond_cutoff: number | null;
  /** The earliest "valid until" date that would pass. */
  required_valid_until: string;
}

export function checkExpiryBuffer(
  expiryDate: string | null | undefined,
  cutoff: string = DEFAULT_CUTOFF,
  minDays: number = DEFAULT_MIN_DAYS,
): ExpiryResult {
  const cutoffT = parseIsoDate(cutoff);
  if (cutoffT === null) throw new Error(`Invalid cutoff date: ${cutoff}`);
  const base = {
    cutoff_date: cutoff,
    min_days: minDays,
    required_valid_until: addDays(cutoff, minDays),
  };
  if (expiryDate === null || expiryDate === undefined || expiryDate === "") {
    return { ...base, severity: "WARNING", code: "DATE_MISSING", expiry_date: null, days_beyond_cutoff: null };
  }
  const t = parseIsoDate(expiryDate);
  if (t === null) {
    return { ...base, severity: "WARNING", code: "DATE_MALFORMED", expiry_date: expiryDate, days_beyond_cutoff: null };
  }
  const days = Math.round((t - cutoffT) / DAY_MS);
  if (days < 0) return { ...base, severity: "CRITICAL", code: "EXPIRED", expiry_date: expiryDate, days_beyond_cutoff: days };
  if (days < minDays) return { ...base, severity: "CRITICAL", code: "NEAR_EXPIRY", expiry_date: expiryDate, days_beyond_cutoff: days };
  return { ...base, severity: "PASS", code: "VALID", expiry_date: expiryDate, days_beyond_cutoff: days };
}

// ------------------------------------------------------------------ name consistency

export interface NameSighting {
  name: string;
  filename: string;
  page_number: number;
}

export interface NameConsistencyResult {
  severity: Severity;
  code: "NAME_MATCH" | "NAME_DRIFT" | "NAME_MISMATCH" | "NAME_MISSING";
  /** Distinct spellings, in first-seen order. */
  variants: string[];
  /** Human-readable explanation of each difference against the first variant. */
  diffs: string[];
}

/** Case-fold, Unicode-normalise and collapse whitespace. Punctuation is kept on purpose. */
export function normalizeName(name: string): string {
  return name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-IN");
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** "s." / "s" is an initial of "sharma". */
function isInitialOf(short: string, full: string): boolean {
  const s = short.replace(/\.$/, "");
  return s.length === 1 && full.length > 1 && full.startsWith(s);
}

export function describeNameDiff(a: string, b: string): { kind: "abbreviation" | "spelling" | "different"; detail: string } {
  const ta = normalizeName(a).split(" ");
  const tb = normalizeName(b).split(" ");
  if (ta.length === tb.length) {
    const pairs = ta.map((t, i) => [t, tb[i]] as const).filter(([x, y]) => x !== y);
    if (pairs.every(([x, y]) => isInitialOf(x, y) || isInitialOf(y, x))) {
      return {
        kind: "abbreviation",
        detail: pairs.map(([x, y]) => `"${x}" is an initial of "${y}"`).join("; "),
      };
    }
  }
  const dist = levenshtein(normalizeName(a), normalizeName(b));
  if (dist <= 2) return { kind: "spelling", detail: `spelling differs by ${dist} character(s)` };
  return { kind: "different", detail: "names do not correspond" };
}

export function checkNameConsistency(sightings: NameSighting[]): NameConsistencyResult {
  const named = sightings.filter((s) => s.name && s.name.trim());
  if (named.length === 0) return { severity: "WARNING", code: "NAME_MISSING", variants: [], diffs: [] };
  const variants: string[] = [];
  const seen = new Set<string>();
  for (const s of named) {
    const key = normalizeName(s.name);
    if (!seen.has(key)) {
      seen.add(key);
      variants.push(s.name.trim());
    }
  }
  if (variants.length === 1) return { severity: "PASS", code: "NAME_MATCH", variants, diffs: [] };
  const diffs = variants.slice(1).map((v) => {
    const d = describeNameDiff(v, variants[0]);
    return `"${v}" vs "${variants[0]}": ${d.detail}`;
  });
  const allRelated = variants.slice(1).every((v) => describeNameDiff(v, variants[0]).kind !== "different");
  return { severity: "CRITICAL", code: allRelated ? "NAME_DRIFT" : "NAME_MISMATCH", variants, diffs };
}

// ------------------------------------------------------------------ helpers over parsed docs

/** First page where a field is non-null, with its value. */
export function findField(
  doc: ParsedDocument,
  field: Evidence["field"],
): Evidence | null {
  for (const p of doc.pages) {
    const v = p.extracted_fields[field];
    if (v !== null && v !== undefined && v !== "") {
      return { filename: p.filename, page_number: p.page_number, field, value: v as string | number };
    }
  }
  return null;
}

const SEVERITY_RANK: Record<Severity, number> = { PASS: 0, WARNING: 1, CRITICAL: 2 };

export function worstSeverity(items: { severity: Severity }[]): Severity {
  return items.reduce<Severity>((w, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[w] ? f.severity : w), "PASS");
}

// ------------------------------------------------------------------ the full audit

export interface AuditOptions {
  /** Override the cutoff read from the scheme (tests / what-if). */
  cutoff?: string;
}

export function buildAuditReport(bundle: ParseBundle, opts: AuditOptions = {}): AuditReport {
  const docs = bundle.documents;
  const scheme = docs.find((d) => d.doc_type === "scheme_rules");
  const income = docs.find((d) => d.doc_type === "income_certificate");
  const marksheet = docs.find((d) => d.doc_type === "marksheet");
  const domicile = docs.find((d) => d.doc_type === "domicile_certificate");
  const rules = deriveSchemeRules(scheme);
  const cutoff = opts.cutoff ?? rules.cutoff_date;
  const findings: Finding[] = [];

  // A clause is a valid citation only if its own text states the rule being applied.
  // Same clause number in a different scheme's PDF must never be cited as support.
  const supports = (clauseId: string, statesRule: (text: string) => boolean): CitationOrUnverified => {
    const c = citeSchemeClause(scheme, clauseId);
    return c !== UNVERIFIED && statesRule(c.clause_text) ? c : UNVERIFIED;
  };
  const incomeCite = rules.from_document.income_limit_inr ? citeSchemeClause(scheme, CLAUSE_INCOME) : UNVERIFIED;
  const validityCite = rules.from_document.min_validity_days ? citeSchemeClause(scheme, CLAUSE_VALIDITY) : UNVERIFIED;
  const meritCite = rules.from_document.min_cgpa ? citeSchemeClause(scheme, CLAUSE_MERIT) : UNVERIFIED;
  const nameCite = supports(CLAUSE_NAME, (t) => /\bname\b/i.test(t) && /\bmatch/i.test(t));
  const domicileCite = supports(CLAUSE_DOMICILE, (t) => /\bdomicile\b/i.test(t));

  if (scheme) {
    const gaps = (
      [
        [incomeCite, CLAUSE_INCOME, `annual income limit (Clause ${CLAUSE_INCOME})`],
        [validityCite, CLAUSE_VALIDITY, `certificate validity buffer (Clause ${CLAUSE_VALIDITY})`],
        [nameCite, CLAUSE_NAME, `exact name match (Clause ${CLAUSE_NAME})`],
        [meritCite, CLAUSE_MERIT, `minimum CGPA (Clause ${CLAUSE_MERIT})`],
      ] as const
    ).filter(([c]) => c === UNVERIFIED);
    const missing = gaps.map(([, , label]) => label as string);
    const missingClauses = gaps.map(([, id]) => id as string);
    if (missing.length) {
      findings.push({
        check: "DOCUMENT_PRESENCE",
        code: missing.length === 4 ? "SCHEME_RULES_NOT_MATCHED" : "SCHEME_RULES_INCOMPLETE",
        severity: "WARNING",
        message: `${scheme.filename} does not state: ${missing.join("; ")}. ${
          missing.length === 4 ? "It may be the rules of a different scheme. " : ""
        }Default thresholds were used for these checks and their citations are UNVERIFIED.`,
        rule_citation: UNVERIFIED,
        evidence: [],
        requires_elicitation: false,
        params: { filename: scheme.filename, missing_rules: missing, missing_clauses: missingClauses },
      });
    }
  }

  if (!scheme) {
    findings.push({
      check: "DOCUMENT_PRESENCE",
      code: "SCHEME_RULES_MISSING",
      severity: "WARNING",
      message:
        "No scheme rules PDF was found in the bundle. Every rule citation is UNVERIFIED and default thresholds were used.",
      rule_citation: UNVERIFIED,
      evidence: [],
      requires_elicitation: false,
    });
  }

  for (const err of bundle.errors) {
    findings.push({
      check: "DOCUMENT_PRESENCE",
      code: `UNREADABLE_${err.type}`,
      severity: "WARNING",
      message: `${err.filename} could not be read (${err.type}): ${err.message}. It was excluded from the audit.`,
      rule_citation: UNVERIFIED,
      evidence: [],
      requires_elicitation: false,
      params: { filename: err.filename, error_type: err.type },
    });
  }

  // --- Clause 2.1: income slab (income certificate only, per Clause 2.2)
  if (!income) {
    findings.push({
      check: "DOCUMENT_PRESENCE",
      code: "INCOME_CERTIFICATE_MISSING",
      severity: "CRITICAL",
      message: "No income certificate found; income eligibility cannot be shown.",
      rule_citation: incomeCite,
      evidence: [],
      requires_elicitation: false,
    });
  } else {
    const ev = findField(income, "income_inr");
    const r = checkIncomeSlab(ev ? Number(ev.value) : null, rules.income_limit_inr);
    const fmt = (n: number) => `INR ${n.toLocaleString("en-IN")}`;
    findings.push({
      check: "INCOME_SLAB",
      code: r.code,
      severity: r.severity,
      message:
        r.code === "INCOME_MISSING"
          ? `Annual family income not found in ${income.filename}.`
          : r.code === "INCOME_WITHIN_LIMIT"
            ? `Income ${fmt(r.income_inr!)} is within the limit of ${fmt(r.limit_inr)} (margin ${fmt(r.margin_inr!)}).`
            : `Income ${fmt(r.income_inr!)} exceeds the limit of ${fmt(r.limit_inr)} by ${fmt(-r.margin_inr!)}.`,
      rule_citation: incomeCite,
      evidence: ev ? [ev] : [],
      requires_elicitation: false,
      params: { filename: income.filename, income_inr: r.income_inr, limit_inr: r.limit_inr, margin_inr: r.margin_inr },
    });
  }

  // --- Clause 3.2: validity buffer for every certificate
  for (const cert of [income, domicile]) {
    if (!cert) continue;
    const ev = findField(cert, "expiry_date");
    const rawEv = ev ?? findField(cert, "expiry_date_raw");
    const r = checkExpiryBuffer(ev ? String(ev.value) : rawEv ? String(rawEv.value) : null, cutoff, rules.min_validity_days);
    const messages: Record<ExpiryResult["code"], string> = {
      VALID: `${cert.filename} is valid until ${r.expiry_date}, ${r.days_beyond_cutoff} days beyond the ${cutoff} cutoff (needs ${r.min_days}).`,
      NEAR_EXPIRY: `${cert.filename} expires ${r.expiry_date}, only ${r.days_beyond_cutoff} days after the ${cutoff} cutoff; it must be valid until at least ${r.required_valid_until}.`,
      EXPIRED: `${cert.filename} expired on ${r.expiry_date}, ${-(r.days_beyond_cutoff ?? 0)} days before the ${cutoff} cutoff.`,
      DATE_MISSING: `No validity date found in ${cert.filename}.`,
      DATE_MALFORMED: `Validity date "${r.expiry_date}" in ${cert.filename} is not a recognised date; check it by hand.`,
    };
    findings.push({
      check: "EXPIRY_BUFFER",
      code: r.code,
      severity: r.severity,
      message: messages[r.code],
      rule_citation: validityCite,
      evidence: rawEv ? [rawEv] : [],
      requires_elicitation: r.code === "NEAR_EXPIRY" || r.code === "EXPIRED",
      params: {
        filename: cert.filename,
        expiry_date: r.expiry_date,
        cutoff_date: r.cutoff_date,
        min_days: r.min_days,
        days_beyond_cutoff: r.days_beyond_cutoff,
        required_valid_until: r.required_valid_until,
      },
    });
  }

  if (!domicile) {
    findings.push({
      check: "DOCUMENT_PRESENCE",
      code: "DOMICILE_CERTIFICATE_MISSING",
      severity: "CRITICAL",
      message: "No domicile certificate found.",
      rule_citation: domicileCite,
      evidence: [],
      requires_elicitation: false,
    });
  }

  // --- Clause 4.1: legal name must match exactly across applicant documents
  const applicantDocs = [marksheet, income, domicile].filter((d): d is ParsedDocument => Boolean(d));
  const nameEvidence = applicantDocs
    .map((d) => findField(d, "name"))
    .filter((e): e is Evidence => e !== null);
  const nameResult = checkNameConsistency(
    nameEvidence.map((e) => ({ name: String(e.value), filename: e.filename, page_number: e.page_number })),
  );
  // Mark which sightings are the outliers against the suggested canonical (marksheet) name.
  const marksheetNameEv = marksheet ? findField(marksheet, "name") : null;
  const canonical = marksheetNameEv ? String(marksheetNameEv.value) : (nameResult.variants[0] ?? null);
  if (nameResult.severity === "CRITICAL" && canonical) {
    for (const e of nameEvidence) e.flagged = normalizeName(String(e.value)) !== normalizeName(canonical);
  }
  findings.push({
    check: "NAME_CONSISTENCY",
    code: nameResult.code,
    severity: nameResult.severity,
    message:
      nameResult.code === "NAME_MATCH"
        ? `Name "${nameResult.variants[0]}" matches across all documents.`
        : nameResult.code === "NAME_MISSING"
          ? "No applicant name could be read from any document."
          : `Name differs across documents: ${nameResult.diffs.join("; ")}.`,
    rule_citation: nameCite,
    evidence: nameEvidence,
    requires_elicitation: nameResult.severity === "CRITICAL",
    params: { variants: nameResult.variants },
  });

  // --- Clause 5.1: merit
  if (marksheet) {
    const ev = findField(marksheet, "cgpa");
    const cgpa = ev ? Number(ev.value) : null;
    const ok = cgpa !== null && cgpa >= rules.min_cgpa;
    findings.push({
      check: "MERIT_CGPA",
      code: cgpa === null ? "CGPA_MISSING" : ok ? "CGPA_OK" : "CGPA_BELOW_MINIMUM",
      severity: cgpa === null ? "WARNING" : ok ? "PASS" : "CRITICAL",
      message:
        cgpa === null
          ? `CGPA not found in ${marksheet.filename}.`
          : `CGPA ${cgpa} ${ok ? "meets" : "is below"} the minimum of ${rules.min_cgpa}.`,
      rule_citation: meritCite,
      evidence: ev ? [ev] : [],
      requires_elicitation: false,
      params: { filename: marksheet.filename, cgpa, min_cgpa: rules.min_cgpa },
    });
  }

  const severity = worstSeverity(findings);
  return {
    cutoff_date: cutoff,
    verdict: severity === "CRITICAL" ? "REJECTION_RISK" : severity === "WARNING" ? "NEEDS_REVIEW" : "READY",
    severity,
    requires_elicitation: findings.some((f) => f.requires_elicitation),
    findings,
    names_found: nameEvidence,
    canonical_name_suggestion: canonical,
    rules: { ...rules, cutoff_date: cutoff },
    documents: docs.map((d) => ({ filename: d.filename, doc_type: d.doc_type, page_count: d.page_count })),
    parse_errors: bundle.errors,
  };
}
