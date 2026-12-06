import type { DocType, ExtractedFields, ParseBundle, ParsedDocument } from "../../mcp-server/src/auditor.js";

const EMPTY: ExtractedFields = {
  name: null,
  income_inr: null,
  expiry_date: null,
  expiry_date_raw: null,
  cgpa: null,
  state: null,
  clauses: [],
};

export function doc(filename: string, doc_type: DocType, pages: Partial<ExtractedFields>[]): ParsedDocument {
  return {
    filename,
    doc_type,
    page_count: pages.length,
    pages: pages.map((f, i) => ({
      filename,
      page_number: i + 1,
      raw_text: "",
      extracted_fields: { ...EMPTY, ...f, expiry_date_raw: f.expiry_date_raw ?? f.expiry_date ?? null },
    })),
  };
}

export const CLAUSE_21 =
  "The annual family income of the applicant from all sources must not exceed INR 250,000. Income is taken from a valid income certificate issued by a competent authority.";
export const CLAUSE_32 =
  "Every certificate must remain valid for at least 30 days beyond the application cutoff date of 2026-12-10. Certificates that expire earlier will be rejected during verification.";
export const CLAUSE_41 =
  "The applicant's legal name must match exactly across the marksheet and the income certificate. Initials, abbreviations or spelling variations are treated as a mismatch.";

export const scheme = () =>
  doc("01_scheme_rules_nsp.pdf", "scheme_rules", [
    { clauses: [{ clause_id: "1.2", text: "Applications close on 2026-12-10." }, { clause_id: "2.1", text: CLAUSE_21 }] },
    { clauses: [{ clause_id: "3.2", text: CLAUSE_32 }, { clause_id: "3.3", text: "A domicile certificate is required." }] },
    {
      clauses: [
        { clause_id: "4.1", text: CLAUSE_41 },
        { clause_id: "5.1", text: "Academic merit: a minimum CGPA of 6.0 on a 10-point scale is required." },
      ],
    },
  ]);

export const incomeCert = (over: { name?: string; income?: number | null; expiry?: string | null } = {}) =>
  doc("02_income_certificate.pdf", "income_certificate", [
    { name: over.name ?? "Aarav S.", income_inr: over.income === undefined ? 210000 : over.income },
    { expiry_date: over.expiry === undefined ? "2026-12-22" : over.expiry },
  ]);

export const marksheet = (name = "Aarav Sharma") =>
  doc("03_marksheet_iitm.pdf", "marksheet", [{ name }, { cgpa: 8.4 }]);

export const domicile = (name = "Aarav Sharma") =>
  doc("04_domicile_cert.pdf", "domicile_certificate", [{ name, state: "Uttar Pradesh" }, { expiry_date: "2030-06-14" }]);

/** Mirrors the real demo pack: 2 traps (Clause 3.2 near-expiry, Clause 4.1 name drift). */
export const demoBundle = (): ParseBundle => ({
  documents: [scheme(), incomeCert(), marksheet(), domicile()],
  errors: [],
});

/** Same applicant with every problem fixed. */
export const cleanBundle = (): ParseBundle => ({
  documents: [scheme(), incomeCert({ name: "Aarav Sharma", expiry: "2027-06-30" }), marksheet(), domicile()],
  errors: [],
});
