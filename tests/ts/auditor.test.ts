import { describe, expect, it } from "vitest";

import {
  buildAuditReport,
  checkExpiryBuffer,
  checkIncomeSlab,
  checkNameConsistency,
  citeSchemeClause,
  deriveSchemeRules,
  type Finding,
  UNVERIFIED,
} from "../../mcp-server/src/auditor.js";
import { CLAUSE_32, cleanBundle, demoBundle, doc, domicile, incomeCert, marksheet, scheme } from "./fixtures.js";

const at = (name: string, file = "x.pdf", page = 1) => ({ name, filename: file, page_number: page });

describe("checkIncomeSlab (Clause 2.1)", () => {
  it("passes exactly at the INR 250,000 limit", () => {
    expect(checkIncomeSlab(250_000, 250_000)).toMatchObject({ severity: "PASS", code: "INCOME_WITHIN_LIMIT", margin_inr: 0 });
  });
  it("fails at INR 250,001 (one rupee over)", () => {
    expect(checkIncomeSlab(250_001, 250_000)).toMatchObject({ severity: "CRITICAL", code: "INCOME_EXCEEDS_LIMIT", margin_inr: -1 });
  });
  it("reports the margin for the demo income of INR 210,000", () => {
    expect(checkIncomeSlab(210_000)).toMatchObject({ severity: "PASS", margin_inr: 40_000, limit_inr: 250_000 });
  });
  it.each([null, undefined, Number.NaN, -5])("treats %s as missing, never as zero", (v) => {
    expect(checkIncomeSlab(v as number | null)).toMatchObject({ severity: "WARNING", code: "INCOME_MISSING" });
  });
});

describe("checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days)", () => {
  it("catches the demo trap: valid until 2026-12-22 is only 12 days", () => {
    expect(checkExpiryBuffer("2026-12-22")).toMatchObject({
      severity: "CRITICAL",
      code: "NEAR_EXPIRY",
      days_beyond_cutoff: 12,
      required_valid_until: "2027-01-09",
    });
  });
  it("passes at exactly 30 days (2027-01-09)", () => {
    expect(checkExpiryBuffer("2027-01-09")).toMatchObject({ severity: "PASS", code: "VALID", days_beyond_cutoff: 30 });
  });
  it("fails at 29 days (2027-01-08)", () => {
    expect(checkExpiryBuffer("2027-01-08")).toMatchObject({ severity: "CRITICAL", code: "NEAR_EXPIRY", days_beyond_cutoff: 29 });
  });
  it("flags a certificate expiring on the cutoff day itself", () => {
    expect(checkExpiryBuffer("2026-12-10")).toMatchObject({ code: "NEAR_EXPIRY", days_beyond_cutoff: 0 });
  });
  it("marks an already-expired certificate as EXPIRED", () => {
    expect(checkExpiryBuffer("2026-11-30")).toMatchObject({ severity: "CRITICAL", code: "EXPIRED", days_beyond_cutoff: -10 });
  });
  it.each(["2026-02-30", "22/12/2026", "next year"])("does not guess on malformed date %s", (d) => {
    expect(checkExpiryBuffer(d)).toMatchObject({ severity: "WARNING", code: "DATE_MALFORMED", days_beyond_cutoff: null });
  });
  it("warns when the date is missing", () => {
    expect(checkExpiryBuffer(null)).toMatchObject({ severity: "WARNING", code: "DATE_MISSING" });
  });
  it("honours a custom cutoff and buffer, and is unaffected by leap years", () => {
    expect(checkExpiryBuffer("2028-03-01", "2028-02-28", 2)).toMatchObject({ code: "VALID", days_beyond_cutoff: 2 });
  });
  it("rejects an invalid cutoff instead of comparing against garbage", () => {
    expect(() => checkExpiryBuffer("2026-12-22", "10-12-2026")).toThrow(/Invalid cutoff/);
  });
});

describe("checkNameConsistency (Clause 4.1)", () => {
  it("passes identical names, ignoring case and extra spaces", () => {
    const r = checkNameConsistency([at("Aarav Sharma"), at("AARAV  SHARMA"), at(" aarav sharma ")]);
    expect(r).toMatchObject({ severity: "PASS", code: "NAME_MATCH" });
  });
  it("flags the demo initial drift 'Aarav S.' vs 'Aarav Sharma' as CRITICAL", () => {
    const r = checkNameConsistency([at("Aarav Sharma"), at("Aarav S.")]);
    expect(r.severity).toBe("CRITICAL");
    expect(r.code).toBe("NAME_DRIFT");
    expect(r.variants).toEqual(["Aarav Sharma", "Aarav S."]);
    expect(r.diffs[0]).toMatch(/initial of "sharma"/);
  });
  it("flags a one-letter spelling variation as drift", () => {
    expect(checkNameConsistency([at("Aarav Sharma"), at("Arav Sharma")]).code).toBe("NAME_DRIFT");
  });
  it("flags unrelated names as a mismatch", () => {
    expect(checkNameConsistency([at("Aarav Sharma"), at("Priya Verma")]).code).toBe("NAME_MISMATCH");
  });
  it("warns when no name was found", () => {
    expect(checkNameConsistency([at("  ")])).toMatchObject({ severity: "WARNING", code: "NAME_MISSING" });
  });
});

describe("citeSchemeClause", () => {
  it("returns filename, page and verbatim clause text", () => {
    expect(citeSchemeClause(scheme(), "3.2")).toEqual({
      filename: "01_scheme_rules_nsp.pdf",
      page_number: 2,
      clause_id: "3.2",
      clause_text: CLAUSE_32,
    });
  });
  it("returns UNVERIFIED for a clause that does not exist, or with no scheme", () => {
    expect(citeSchemeClause(scheme(), "9.9")).toBe(UNVERIFIED);
    expect(citeSchemeClause(undefined, "3.2")).toBe(UNVERIFIED);
  });
  it("does not match a clause by prefix (3.2 must not match 3.21)", () => {
    const s = doc("s.pdf", "scheme_rules", [{ clauses: [{ clause_id: "3.21", text: "other" }] }]);
    expect(citeSchemeClause(s, "3.2")).toBe(UNVERIFIED);
  });
});

describe("deriveSchemeRules", () => {
  it("reads thresholds from the scheme's own clause text", () => {
    const r = deriveSchemeRules(scheme());
    expect(r).toMatchObject({ income_limit_inr: 250_000, min_validity_days: 30, cutoff_date: "2026-12-10", min_cgpa: 6 });
    expect(Object.values(r.from_document).every(Boolean)).toBe(true);
  });
  it("follows the document when the scheme changes its numbers", () => {
    const s = doc("s.pdf", "scheme_rules", [
      { clauses: [{ clause_id: "2.1", text: "Income must not exceed INR 3,00,000." }] },
      { clauses: [{ clause_id: "3.2", text: "Valid for at least 45 days beyond the cutoff date of 2027-01-15." }] },
    ]);
    expect(deriveSchemeRules(s)).toMatchObject({ income_limit_inr: 300_000, min_validity_days: 45, cutoff_date: "2027-01-15" });
  });
  it("falls back to defaults and says so when no scheme is given", () => {
    const r = deriveSchemeRules(undefined);
    expect(r.income_limit_inr).toBe(250_000);
    expect(Object.values(r.from_document).some(Boolean)).toBe(false);
  });
});

describe("buildAuditReport", () => {
  const critical = (fs: Finding[]) => fs.filter((f) => f.severity === "CRITICAL");

  it("catches exactly the two demo traps with exact page/clause citations", () => {
    const r = buildAuditReport(demoBundle());
    expect(r.verdict).toBe("REJECTION_RISK");
    expect(r.requires_elicitation).toBe(true);
    const c = critical(r.findings);
    expect(c.map((f) => f.code).sort()).toEqual(["NAME_DRIFT", "NEAR_EXPIRY"]);
    const cites = c.map((f) => (f.rule_citation === UNVERIFIED ? null : [f.rule_citation.clause_id, f.rule_citation.page_number]));
    expect(cites).toEqual(expect.arrayContaining([["3.2", 2], ["4.1", 3]]));
    expect(c.every((f) => f.requires_elicitation)).toBe(true);
  });

  it("cites the evidence page for each applicant value", () => {
    const r = buildAuditReport(demoBundle());
    const expiry = r.findings.find((f) => f.code === "NEAR_EXPIRY")!;
    expect(expiry.evidence[0]).toMatchObject({ filename: "02_income_certificate.pdf", page_number: 2, value: "2026-12-22" });
    expect(r.canonical_name_suggestion).toBe("Aarav Sharma");
  });

  it("is READY with no elicitation when every document is clean", () => {
    const r = buildAuditReport(cleanBundle());
    expect(r.verdict).toBe("READY");
    expect(r.requires_elicitation).toBe(false);
  });

  it("marks every citation UNVERIFIED when the scheme PDF is missing (non-matching scheme)", () => {
    const b = demoBundle();
    b.documents = b.documents.filter((d) => d.doc_type !== "scheme_rules");
    const r = buildAuditReport(b);
    expect(r.findings.find((f) => f.code === "SCHEME_RULES_MISSING")).toBeDefined();
    expect(r.findings.every((f) => f.rule_citation === UNVERIFIED)).toBe(true);
  });

  it("handles a missing validity page as DATE_MISSING, not as valid", () => {
    const cert = incomeCert();
    cert.pages = cert.pages.slice(0, 1);
    const r = buildAuditReport({ documents: [scheme(), cert, marksheet(), domicile()], errors: [] });
    expect(r.findings.find((f) => f.check === "EXPIRY_BUFFER" && f.evidence.length === 0)?.code).toBe("DATE_MISSING");
  });

  it("flags a missing income certificate and over-limit income as CRITICAL", () => {
    const noIncome = buildAuditReport({ documents: [scheme(), marksheet(), domicile()], errors: [] });
    expect(noIncome.findings.find((f) => f.code === "INCOME_CERTIFICATE_MISSING")?.severity).toBe("CRITICAL");
    const rich = buildAuditReport({
      documents: [scheme(), incomeCert({ name: "Aarav Sharma", income: 250_001, expiry: "2027-06-30" }), marksheet(), domicile()],
      errors: [],
    });
    expect(rich.findings.find((f) => f.check === "INCOME_SLAB")?.code).toBe("INCOME_EXCEEDS_LIMIT");
  });

  it("turns unreadable files into warnings and keeps auditing the rest", () => {
    const b = cleanBundle();
    b.errors = [{ type: "CORRUPT_PDF", filename: "05_extra.pdf", message: "Cannot open PDF" }];
    const r = buildAuditReport(b);
    expect(r.findings.find((f) => f.code === "UNREADABLE_CORRUPT_PDF")?.severity).toBe("WARNING");
    expect(r.verdict).toBe("NEEDS_REVIEW");
  });
});
