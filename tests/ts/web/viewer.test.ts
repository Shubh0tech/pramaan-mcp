import { describe, expect, it } from "vitest";

import { buildAuditReport, type Finding } from "../../../mcp-server/src/auditor.js";
import { markdownToText } from "../../../web-app/src/api.js";
import { buildDocumentCards, highlightParts } from "../../../web-app/src/evidence.js";
import { formatDate, formatINR, LANGS, localizeFinding, STRINGS } from "../../../web-app/src/i18n.js";
import { demoBundle } from "../fixtures.js";

const report = () => buildAuditReport(demoBundle());
const find = (code: string) => report().findings.find((f) => f.code === code)!;

describe("evidence cards", () => {
  it("gives each document a status from the findings that use it", () => {
    const cards = buildDocumentCards(report());
    const status = Object.fromEntries(cards.map((c) => [c.filename, c.status]));
    expect(status).toEqual({
      "01_scheme_rules_nsp.pdf": "RULES",
      "02_income_certificate.pdf": "CRITICAL",
      "03_marksheet_iitm.pdf": "PASS",
      "04_domicile_cert.pdf": "PASS",
    });
  });

  it("flags only the outlier spelling, not the documents that agree", () => {
    const ev = find("NAME_DRIFT").evidence;
    expect(ev.filter((e) => e.flagged).map((e) => e.value)).toEqual(["Aarav S."]);
  });

  it("shows the cited clauses on the scheme card, flagged ones marked", () => {
    const scheme = buildDocumentCards(report()).find((c) => c.status === "RULES")!;
    const c32 = scheme.snippets.find((s) => s.key === "3.2")!;
    expect(c32).toMatchObject({ kind: "clause", page_number: 2, flagged: true });
    expect(scheme.snippets.find((s) => s.key === "2.1")?.flagged).toBe(false);
    expect(scheme.snippets.map((s) => s.key)).toEqual(["2.1", "3.2", "4.1", "5.1"]);
  });

  it("adds an unreadable card for each parse error", () => {
    const r = report();
    r.parse_errors = [{ type: "EMPTY_PDF", filename: "scan.pdf", message: "no text" }];
    expect(buildDocumentCards(r).at(-1)).toMatchObject({ filename: "scan.pdf", status: "UNREADABLE" });
  });

  it("highlights the numbers a rule depends on", () => {
    const hits = highlightParts("valid for at least 30 days beyond 2026-12-10, limit INR 250,000")
      .filter((p) => p.hit)
      .map((p) => p.text);
    expect(hits).toEqual(["30 days", "2026-12-10", "INR 250,000"]);
  });
});

describe("affidavit .txt export", () => {
  it("strips Markdown syntax but keeps every word", () => {
    const md = ["# DRAFT — Affidavit", "", "> not legal advice", "", "I, **Aarav Sharma**, declare", "", "---", "", "_footer_"].join("\n");
    const txt = markdownToText(md);
    expect(txt).not.toMatch(/[#*]|^>|^_/m);
    for (const w of ["DRAFT — Affidavit", "not legal advice", "I, Aarav Sharma, declare", "footer"]) expect(txt).toContain(w);
  });
});

describe("i18n", () => {
  it("has every UI string in all three languages", () => {
    const keys = Object.keys(STRINGS.en).sort();
    for (const l of LANGS) {
      expect(Object.keys(STRINGS[l.id]).sort()).toEqual(keys);
      expect(Object.values(STRINGS[l.id]).every((v) => v.trim().length > 0)).toBe(true);
    }
  });

  it("localises the expiry trap with the engine's numbers, in all languages", () => {
    const f = find("NEAR_EXPIRY");
    expect(localizeFinding(f, "en").detail).toContain("only 12 days");
    expect(localizeFinding(f, "hi").detail).toMatch(/केवल 12 दिन/);
    expect(localizeFinding(f, "hinglish").detail).toContain("sirf 12 din");
    for (const l of ["en", "hi", "hinglish"] as const) expect(localizeFinding(f, l).detail).toContain("30");
  });

  it("names both spellings in the name-drift explanation", () => {
    for (const l of ["en", "hi", "hinglish"] as const) {
      const d = localizeFinding(find("NAME_DRIFT"), l).detail;
      expect(d).toContain("Aarav S.");
      expect(d).toContain("Aarav Sharma");
    }
  });

  it("falls back to the engine's English message instead of inventing numbers", () => {
    const f: Finding = { ...find("NEAR_EXPIRY"), params: {} };
    expect(localizeFinding(f, "hi").detail).toBe(f.message);
  });

  it("formats rupees and dates for Indian readers", () => {
    expect(formatINR(210000)).toBe("₹2,10,000");
    expect(formatDate("2026-12-22", "en")).toMatch(/22 Dec 2026/);
    expect(formatDate("2026-12-22", "hi")).toMatch(/22.*2026/);
    expect(formatDate("22/12/2026", "en")).toBe("22/12/2026");
  });
});
