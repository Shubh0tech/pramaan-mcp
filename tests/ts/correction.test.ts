import { describe, expect, it } from "vitest";

import { buildAuditReport } from "../../mcp-server/src/auditor.js";
import {
  buildCorrectionPack,
  ConfirmationError,
  correctionPackToMarkdown,
} from "../../mcp-server/src/correction.js";
import { cleanBundle, demoBundle } from "./fixtures.js";

const report = () => buildAuditReport(demoBundle());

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

  it("drafts a bilingual plan and affidavit grounded in the cited clauses", () => {
    const pack = buildCorrectionPack(report(), { confirmed_legal_name: "aarav sharma ", include_renewal_checklist: true });
    expect(pack.action_plan).toHaveLength(2);
    for (const a of pack.action_plan) {
      expect(a.hi).toMatch(/[ऀ-ॿ]/); // contains Devanagari
      expect(a.hinglish).toMatch(/^[ -~]+$/); // Roman script only
      expect(a.hinglish.length).toBeGreaterThan(20);
      expect(a.citation).toMatch(/01_scheme_rules_nsp\.pdf, Page \d, Clause \d\.\d/);
    }
    expect(pack.affidavit_markdown).toContain('"Aarav S." as written in 02_income_certificate.pdf, Page 1');
    expect(pack.affidavit_markdown).toContain("Clause 4.1");
    expect(pack.affidavit_markdown).toContain("DRAFT");
    expect(pack.renewal_checklist.length).toBeGreaterThan(0);
    expect(pack.renewal_checklist.map((r) => r.en).join(" ")).toContain("2027-01-09");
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
