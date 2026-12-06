/**
 * Bilingual (English + Hindi) action plan and correction-affidavit DRAFT.
 *
 * This module is only reachable with a HumanConfirmation, which index.ts obtains through MCP
 * Elicitation. It never invents facts: every line is built from AuditReport findings and
 * their citations. Personal details that the documents do not contain are left as blanks.
 */

import {
  addDays,
  type AuditReport,
  type Finding,
  formatCitation,
  normalizeName,
  UNVERIFIED,
} from "./auditor.js";

export interface HumanConfirmation {
  confirmed_legal_name: string;
  include_renewal_checklist: boolean;
}

export interface ActionItem {
  en: string;
  hi: string;
  /** Hindi in Roman script, the way most students actually text. */
  hinglish: string;
  citation: string;
}

export interface CorrectionPack {
  confirmed_legal_name: string;
  action_plan: ActionItem[];
  renewal_checklist: ActionItem[];
  affidavit_markdown: string | null;
  disclaimer: { en: string; hi: string; hinglish: string };
}

export class ConfirmationError extends Error {
  constructor(
    public readonly code: "NAME_EMPTY" | "NAME_NOT_IN_EVIDENCE",
    message: string,
  ) {
    super(message);
    this.name = "ConfirmationError";
  }
}

const BLANK = "____________";

/**
 * The confirmed name must be one of the spellings actually present in the documents.
 * A human can pick between evidence; they cannot introduce a name no document supports.
 */
export function validateConfirmation(report: AuditReport, c: HumanConfirmation): void {
  const name = c.confirmed_legal_name?.trim();
  if (!name) throw new ConfirmationError("NAME_EMPTY", "confirmed_legal_name is empty.");
  const known = new Set(report.names_found.map((e) => normalizeName(String(e.value))));
  if (!known.has(normalizeName(name))) {
    throw new ConfirmationError(
      "NAME_NOT_IN_EVIDENCE",
      `"${name}" does not appear in any uploaded document. Choose one of: ${[...new Set(report.names_found.map((e) => String(e.value)))].join(", ")}.`,
    );
  }
}

function actionFor(f: Finding, legalName: string, minDays: number): ActionItem | null {
  const citation = formatCitation(f.rule_citation);
  switch (f.code) {
    case "NAME_DRIFT":
    case "NAME_MISMATCH": {
      const others = f.evidence
        .filter((e) => normalizeName(String(e.value)) !== normalizeName(legalName))
        .map((e) => `"${e.value}" (${e.filename}, Page ${e.page_number})`);
      if (others.length === 0) return null;
      return {
        en: `Get these documents corrected to your legal name "${legalName}": ${others.join(", ")}. Until then, attach a notarised affidavit stating both names belong to you.`,
        hi: `इन दस्तावेज़ों में नाम अपने कानूनी नाम "${legalName}" के अनुसार ठीक करवाएँ: ${others.join(", ")}। तब तक एक नोटरी से सत्यापित शपथ-पत्र (affidavit) लगाएँ कि दोनों नाम आपके ही हैं।`,
        hinglish: `In documents mein naam apne legal naam "${legalName}" ke hisaab se theek karwayein: ${others.join(", ")}. Tab tak ek notarised affidavit lagayein ki dono naam aapke hi hain.`,
        citation,
      };
    }
    case "NEAR_EXPIRY":
    case "EXPIRED": {
      const ev = f.evidence[0];
      const where = ev ? `${ev.filename} (Page ${ev.page_number})` : "the certificate";
      return {
        en: `Renew ${where} now. ${f.message}`,
        hi: `${where} का तुरंत नवीनीकरण (renewal) करवाएँ। यह प्रमाणपत्र कटऑफ़ तिथि के बाद ज़रूरी ${minDays} दिनों तक मान्य नहीं है।`,
        hinglish: `${where} ko abhi renew karwayein. Yeh certificate cutoff date ke baad zaroori ${minDays} din tak valid nahi hai.`,
        citation,
      };
    }
    case "INCOME_EXCEEDS_LIMIT":
      return {
        en: `${f.message} You are not eligible under this clause unless the income certificate is wrong; if it is, ask the issuing office to correct it.`,
        hi: `आपकी पारिवारिक आय सीमा से अधिक है। यदि आय प्रमाणपत्र में गलती है, तो जारी करने वाले कार्यालय से उसे ठीक करवाएँ।`,
        hinglish: "Aapki family income limit se zyada hai. Agar income certificate mein galti hai, toh issuing office se use theek karwayein.",
        citation,
      };
    case "INCOME_CERTIFICATE_MISSING":
    case "DOMICILE_CERTIFICATE_MISSING":
      return {
        en: `${f.message} Obtain it from the competent authority and add it to the bundle.`,
        hi: `ज़रूरी प्रमाणपत्र नहीं मिला। सक्षम अधिकारी से बनवाकर आवेदन में जोड़ें।`,
        hinglish: "Zaroori certificate nahi mila. Competent authority se banwakar application mein jodein.",
        citation,
      };
    default:
      return null;
  }
}

function renewalChecklist(report: AuditReport): ActionItem[] {
  const expiring = report.findings.filter((f) => f.code === "NEAR_EXPIRY" || f.code === "EXPIRED");
  if (expiring.length === 0) return [];
  const validUntil = addDays(report.rules.cutoff_date, report.rules.min_validity_days);
  const need = `it is valid until at least ${validUntil}`;
  const cite = formatCitation(expiring[0].rule_citation);
  return [
    {
      en: "Apply for renewal at the issuing office (Tehsil / e-District portal) as soon as possible.",
      hi: "जारी करने वाले कार्यालय (तहसील / ई-डिस्ट्रिक्ट पोर्टल) पर जल्द से जल्द नवीनीकरण के लिए आवेदन करें।",
      hinglish: "Issuing office (Tehsil / e-District portal) par jaldi se jaldi renewal ke liye apply karein.",
      citation: cite,
    },
    {
      en: "Carry the old certificate, an ID proof, a fresh self-declaration of family income, and passport photos.",
      hi: "पुराना प्रमाणपत्र, पहचान पत्र, पारिवारिक आय का नया स्व-घोषणा पत्र और पासपोर्ट फ़ोटो साथ रखें।",
      hinglish: "Purana certificate, ID proof, family income ka naya self-declaration aur passport photos saath rakhein.",
      citation: cite,
    },
    {
      en: `Make sure the renewed certificate is issued in your legal name and that ${need}.`,
      hi: `ध्यान रखें कि नया प्रमाणपत्र आपके कानूनी नाम पर बने और ${validUntil} तक मान्य हो।`,
      hinglish: `Dhyan rakhein ki naya certificate aapke legal naam par bane aur ${validUntil} tak valid ho.`,
      citation: cite,
    },
    {
      en: "Upload the renewed certificate and keep the acknowledgement receipt until the scholarship is sanctioned.",
      hi: "नया प्रमाणपत्र अपलोड करें और छात्रवृत्ति स्वीकृत होने तक पावती रसीद संभालकर रखें।",
      hinglish: "Naya certificate upload karein aur scholarship sanction hone tak acknowledgement receipt sambhaal kar rakhein.",
      citation: cite,
    },
  ];
}

function affidavit(report: AuditReport, legalName: string): string | null {
  const nameFinding = report.findings.find((f) => f.code === "NAME_DRIFT" || f.code === "NAME_MISMATCH");
  if (!nameFinding) return null;
  const variants = nameFinding.evidence.filter(
    (e) => normalizeName(String(e.value)) !== normalizeName(legalName),
  );
  if (variants.length === 0) return null;
  const variantLines = variants
    .map((e) => `   - "${e.value}" as written in ${e.filename}, Page ${e.page_number}`)
    .join("\n");
  return [
    "# DRAFT — Affidavit for Name Correction (One and the Same Person)",
    "",
    "> DRAFT generated by Pramaan for review. It is not legal advice and has no legal effect until",
    "> it is checked, printed on stamp paper of the value required in your state, signed, and notarised.",
    "",
    `I, **${legalName}**, son/daughter of ${BLANK}, aged ${BLANK} years, residing at ${BLANK}, do hereby solemnly affirm and declare as under:`,
    "",
    `1. That my correct and legal name is **${legalName}**.`,
    "2. That in the following document(s) my name has been recorded as:",
    variantLines,
    `3. That the name(s) listed above and **${legalName}** refer to one and the same person, that is, me.`,
    `4. That this affidavit is made to satisfy ${formatCitation(nameFinding.rule_citation)} of the scholarship scheme rules${
      nameFinding.rule_citation !== UNVERIFIED ? `, which states: "${nameFinding.rule_citation.clause_text.replace(/\.$/, "")}".` : "."
    }`,
    "",
    "## Verification",
    "",
    `Verified at ${BLANK} on this ${BLANK} day of ${BLANK}, that the contents of this affidavit are true and correct to the best of my knowledge and belief, and nothing material has been concealed.`,
    "",
    `Deponent: ${legalName}`,
    "",
    "---",
    "",
    "## हिंदी सारांश",
    "",
    `मैं, **${legalName}**, शपथपूर्वक घोषणा करता/करती हूँ कि ऊपर दिए गए दस्तावेज़ों में लिखा नाम और **${legalName}** एक ही व्यक्ति (मैं) के नाम हैं। यह शपथ-पत्र छात्रवृत्ति नियम ${formatCitation(nameFinding.rule_citation)} की पूर्ति के लिए है।`,
    "",
  ].join("\n");
}

export function buildCorrectionPack(report: AuditReport, confirmation: HumanConfirmation): CorrectionPack {
  validateConfirmation(report, confirmation);
  const legalName = confirmation.confirmed_legal_name.trim();
  const action_plan = report.findings
    .map((f) => actionFor(f, legalName, report.rules.min_validity_days))
    .filter((a): a is ActionItem => a !== null);
  return {
    confirmed_legal_name: legalName,
    action_plan,
    renewal_checklist: confirmation.include_renewal_checklist ? renewalChecklist(report) : [],
    affidavit_markdown: affidavit(report, legalName),
    disclaimer: {
      en: "Pramaan checks documents against the scheme rules you uploaded. Confirm every step with the scholarship office before acting.",
      hi: "प्रमाण आपके अपलोड किए गए नियमों से दस्तावेज़ों की जाँच करता है। कोई भी कदम उठाने से पहले छात्रवृत्ति कार्यालय से पुष्टि करें।",
      hinglish: "Pramaan aapke upload kiye gaye rules se documents check karta hai. Koi bhi step lene se pehle scholarship office se confirm karein.",
    },
  };
}

export function correctionPackToMarkdown(pack: CorrectionPack): string {
  const list = (items: ActionItem[]) =>
    items.map((a, i) => `${i + 1}. ${a.en}\n   ${a.hi}\n   _Source: ${a.citation}_`).join("\n");
  const parts = [
    `# Pramaan Action Plan — ${pack.confirmed_legal_name}`,
    "",
    "## Action Plan / कार्य योजना",
    "",
    pack.action_plan.length ? list(pack.action_plan) : "No corrective action needed. / कोई सुधार ज़रूरी नहीं।",
  ];
  if (pack.renewal_checklist.length) {
    parts.push("", "## Renewal Checklist / नवीनीकरण सूची", "", list(pack.renewal_checklist));
  }
  if (pack.affidavit_markdown) parts.push("", "---", "", pack.affidavit_markdown);
  parts.push("", `_${pack.disclaimer.en}_`, `_${pack.disclaimer.hi}_`, "");
  return parts.join("\n");
}
