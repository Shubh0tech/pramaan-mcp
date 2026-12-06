import { describe, expect, it } from "vitest";

import { buildAuditReport } from "../../mcp-server/src/auditor.js";
import {
  buildCorrectionPack,
  ConfirmationError,
  correctionPackToMarkdown,
  PLAN_LANGS,
} from "../../mcp-server/src/correction.js";
import { cleanBundle, demoBundle } from "./fixtures.js";

const report = () => buildAuditReport(demoBundle());

/** One letter of each script, so a translation can't silently fall back to English. */
const SCRIPT = {
  hi: /[ऀ-ॿ]/,
  mr: /[ऀ-ॿ]/,
  ta: /[஀-௿]/,
  te: /[ఀ-౿]/,
  bn: /[ঀ-৿]/,
};

describe("correction pack", () => {
  it("refuses an empty confirmed name", () => {
    expect(() => buildCorrectionPack(report(), { confirmed_legal_name: "  ", include_renewal_checklist: true })).toThrow(
      ConfirmationError,
    );
  });

  it("refuses a name that no uploaded document contains", () => {
    try {
      buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Kumar Sharma", include_renewal_checklist: true });
      expect.unreachable();
    } catch (e) {
      expect((e as ConfirmationError).code).toBe("NAME_NOT_IN_EVIDENCE");
    }
  });

  it("drafts a six-language plan and affidavit grounded in the cited clauses", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "aarav sharma ", include_renewal_checklist: true });
    expect(pack.action_plan).toHaveLength(2);
    for (const a of [...pack.action_plan, ...pack.renewal_checklist]) {
      for (const l of PLAN_LANGS) expect(a[l].length, l).toBeGreaterThan(20);
      expect(a.hi).toMatch(SCRIPT.hi);
      expect(a.mr).toMatch(SCRIPT.mr);
      expect(a.ta).toMatch(SCRIPT.ta);
      expect(a.te).toMatch(SCRIPT.te);
      expect(a.bn).toMatch(SCRIPT.bn);
      expect(a.citation).toMatch(/01_scheme_rules_nsp\.pdf, Page \d, Clause \d\.\d/);
      expect(a.ref).toMatchObject({ filename: "01_scheme_rules_nsp.pdf" });
      expect(a).not.toHaveProperty("hinglish");
    }
    expect(pack.affidavit_markdown).toContain('"Aarav S." as written in 02_income_certificate.pdf, Page 1');
    expect(pack.affidavit_markdown).toContain("Clause 4.1");
    expect(pack.affidavit_markdown).toContain("DRAFT");
    expect(pack.renewal_checklist.length).toBeGreaterThan(0);
    for (const l of PLAN_LANGS) expect(pack.renewal_checklist.map((r) => r[l]).join(" "), l).toContain("2027-01-09");
    expect(Object.keys(pack.disclaimer).sort()).toEqual([...PLAN_LANGS].sort());
  });

  it("writes no English words into the non-English action items", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: true });
    for (const a of [...pack.action_plan, ...pack.renewal_checklist]) {
      for (const l of PLAN_LANGS.filter((x) => x !== "en")) {
        // File names and the quoted names are evidence and stay as written.
        const rest = a[l].replace(/\S+\.pdf/g, "").replace(/"[^"]*"/g, "");
        expect(rest, `${l}: ${a[l]}`).not.toMatch(/[A-Za-z]/);
      }
    }
    for (const l of PLAN_LANGS.filter((x) => x !== "en")) expect(pack.disclaimer[l]).not.toMatch(/[A-Za-z]/);
  });

  it("uses the page word of each language inside action items", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: false });
    const name = pack.action_plan.find((a) => a.en.includes("legal name"))!;
    expect(name.en).toContain("02_income_certificate.pdf, Page 1");
    expect(name.ta).toContain("02_income_certificate.pdf, பக்கம் 1");
    expect(name.mr).toContain("02_income_certificate.pdf, पान 1");
  });

  it("exports Markdown in English plus the chosen language", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: true });
    const ta = correctionPackToMarkdown(pack, "ta");
    expect(ta).toContain("## Action Plan / செயல் திட்டம்");
    expect(ta).toContain(pack.action_plan[0].ta);
    expect(ta).not.toContain(pack.action_plan[0].hi);
    expect(correctionPackToMarkdown(pack)).toContain(pack.action_plan[0].hi); // Hindi by default
    expect(correctionPackToMarkdown(pack, "en")).toContain(pack.action_plan[0].hi);
  });

  it("omits the renewal checklist when the human unticks it", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: false });
    expect(pack.renewal_checklist).toEqual([]);
  });

  it("does not invent personal details: unknown fields stay blank", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "Aarav Sharma", include_renewal_checklist: true });
    expect(pack.affidavit_markdown).toContain("son/daughter of ____________");
    expect(pack.affidavit_markdown).not.toContain("Rakesh");
  });

  it("produces no affidavit when there is no name conflict", () => {
    const pack = buildCorrectionPack(buildAuditReport(cleanBundle()), {
      confirmed_legal_name: "Aarav Sharma",
      include_renewal_checklist: true,
    });
    expect(pack.affidavit_markdown).toBeNull();
    expect(correctionPackToMarkdown(pack)).toContain("No corrective action needed");
  });
});
