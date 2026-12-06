/**
 * UI strings and finding localisation for English, Hindi and Hinglish.
 * Every number and date shown comes from the engine's Finding.params: nothing is recomputed here.
 */

import type { DocType, Finding, Severity, Verdict } from "../../mcp-server/src/auditor";

export type Lang = "en" | "hi" | "hinglish";
export const LANGS: { id: Lang; label: string }[] = [
  { id: "hi", label: "हिंदी" },
  { id: "hinglish", label: "Hinglish" },
  { id: "en", label: "English" },
];

const en = {
  tagline: "Evidence-first scholarship eligibility auditor",
  loadDemo: "Load Demo Scholarship Bundle (4 Synthetic PDFs)",
  loadDemoShort: "Load demo bundle",
  evidenceTitle: "Document Evidence",
  evidenceSub: "Every finding points to an exact file, page and clause.",
  auditTitle: "Audit & Action Plan",
  auditSub: "Deterministic checks first. Explanations second.",
  dropTitle: "Drop scholarship PDFs here",
  dropHint: "Scheme rules + income certificate + marksheet + domicile certificate. Or click to choose files.",
  dropAgain: "Drop more PDFs to start a new audit",
  emptyTitle: "No audit yet",
  emptyBody: "Load the demo bundle or drop your own PDFs. Pramaan reads them, checks every rule, and shows its evidence.",
  task: "Background task",
  stepExtract: "Extract text",
  stepChecks: "Deterministic checks",
  stepReport: "Cited report",
  trapsTitle: "Rejection traps caught",
  trapsNone: "No rejection traps found.",
  passedTitle: "Checks passed",
  gateTitle: "Human-in-the-Loop Elicitation Gate",
  gatePaused: "Paused for your confirmation",
  gateIntro:
    "Pramaan found a name or date conflict. It will not draft an affidavit or letter until you confirm the details below.",
  gateNameQ: "Which name is your legal name?",
  gateSuggested: "suggested",
  gateFoundIn: "found in",
  gateRenewal: "Include Income Cert Renewal Steps",
  gateConfirm: "Confirm & draft action plan",
  gateDecline: "Don't draft anything",
  declinedTitle: "Nothing was drafted",
  declinedBody: "You chose not to confirm, so Pramaan stopped. Your audit findings are still above.",
  reopen: "Review the gate again",
  noConflictTitle: "No conflicts to correct",
  noConflictBody: "Names and dates are consistent, so no affidavit is needed.",
  planTitle: "Action Checklist",
  renewalTitle: "Renewal Checklist",
  affidavitTitle: "Correction Affidavit (draft)",
  downloadMd: "Affidavit .md",
  downloadTxt: "Affidavit .txt",
  downloadPlan: "Full plan .md",
  source: "Source",
  rulesSource: "Rules source",
  read: "Read",
  unreadable: "Unreadable",
  queued: "Queued",
  openPdf: "Open PDF",
  pages: "pages",
  unverified: "UNVERIFIED",
  startOver: "Start over",
  errorTitle: "Something went wrong",
  confirmedAs: "Confirmed legal name",
  field_name: "Name",
  field_income_inr: "Annual family income",
  field_expiry_date: "Valid until",
  field_expiry_date_raw: "Valid until (as written)",
  field_cgpa: "CGPA",
  field_state: "State",
};

type Strings = typeof en;

const hi: Strings = {
  tagline: "सबूत-आधारित छात्रवृत्ति पात्रता जाँच",
  loadDemo: "डेमो छात्रवृत्ति बंडल लोड करें (4 नमूना PDF)",
  loadDemoShort: "डेमो बंडल लोड करें",
  evidenceTitle: "दस्तावेज़ी सबूत",
  evidenceSub: "हर नतीजा सटीक फ़ाइल, पेज और नियम (clause) बताता है।",
  auditTitle: "जाँच और कार्य योजना",
  auditSub: "पहले पक्का हिसाब, फिर समझाना।",
  dropTitle: "छात्रवृत्ति PDF यहाँ छोड़ें",
  dropHint: "योजना नियम + आय प्रमाणपत्र + मार्कशीट + निवास प्रमाणपत्र। या फ़ाइलें चुनने के लिए क्लिक करें।",
  dropAgain: "नई जाँच के लिए और PDF यहाँ छोड़ें",
  emptyTitle: "अभी कोई जाँच नहीं",
  emptyBody: "डेमो बंडल लोड करें या अपनी PDF छोड़ें। प्रमाण उन्हें पढ़कर हर नियम जाँचता है और सबूत दिखाता है।",
  task: "बैकग्राउंड टास्क",
  stepExtract: "टेक्स्ट निकालना",
  stepChecks: "पक्की जाँच",
  stepReport: "सबूत सहित रिपोर्ट",
  trapsTitle: "अस्वीकृति के ख़तरे पकड़े गए",
  trapsNone: "कोई ख़तरा नहीं मिला।",
  passedTitle: "सफल जाँचें",
  gateTitle: "मानवीय पुष्टि (Elicitation Gate)",
  gatePaused: "आपकी पुष्टि का इंतज़ार",
  gateIntro: "प्रमाण को नाम या तारीख़ में अंतर मिला है। आपकी पुष्टि के बिना यह कोई शपथ-पत्र या पत्र नहीं बनाएगा।",
  gateNameQ: "आपका कानूनी नाम कौन-सा है?",
  gateSuggested: "सुझाया गया",
  gateFoundIn: "मिला",
  gateRenewal: "आय प्रमाणपत्र नवीनीकरण के कदम शामिल करें",
  gateConfirm: "पुष्टि करें और कार्य योजना बनाएँ",
  gateDecline: "कुछ भी न बनाएँ",
  declinedTitle: "कुछ नहीं बनाया गया",
  declinedBody: "आपने पुष्टि नहीं की, इसलिए प्रमाण रुक गया। आपकी जाँच के नतीजे ऊपर हैं।",
  reopen: "फिर से पुष्टि करें",
  noConflictTitle: "सुधार की ज़रूरत नहीं",
  noConflictBody: "नाम और तारीख़ें मेल खाती हैं, इसलिए शपथ-पत्र की ज़रूरत नहीं।",
  planTitle: "कार्य सूची",
  renewalTitle: "नवीनीकरण सूची",
  affidavitTitle: "सुधार शपथ-पत्र (ड्राफ़्ट)",
  downloadMd: "शपथ-पत्र .md",
  downloadTxt: "शपथ-पत्र .txt",
  downloadPlan: "पूरी योजना .md",
  source: "स्रोत",
  rulesSource: "नियमों का स्रोत",
  read: "पढ़ा गया",
  unreadable: "पढ़ा नहीं जा सका",
  queued: "कतार में",
  openPdf: "PDF खोलें",
  pages: "पेज",
  unverified: "UNVERIFIED (असत्यापित)",
  startOver: "फिर से शुरू करें",
  errorTitle: "कुछ गड़बड़ हुई",
  confirmedAs: "पुष्टि किया गया कानूनी नाम",
  field_name: "नाम",
  field_income_inr: "वार्षिक पारिवारिक आय",
  field_expiry_date: "तक मान्य",
  field_expiry_date_raw: "तक मान्य (जैसा लिखा है)",
  field_cgpa: "CGPA",
  field_state: "राज्य",
};

const hinglish: Strings = {
  tagline: "Evidence-first scholarship eligibility check",
  loadDemo: "Demo Scholarship Bundle load karein (4 Synthetic PDFs)",
  loadDemoShort: "Demo bundle load karein",
  evidenceTitle: "Document Evidence",
  evidenceSub: "Har finding exact file, page aur clause batati hai.",
  auditTitle: "Audit aur Action Plan",
  auditSub: "Pehle pakka hisaab, phir explanation.",
  dropTitle: "Scholarship PDFs yahan drop karein",
  dropHint: "Scheme rules + income certificate + marksheet + domicile certificate. Ya click karke files chunein.",
  dropAgain: "Naye audit ke liye aur PDFs drop karein",
  emptyTitle: "Abhi koi audit nahi",
  emptyBody: "Demo bundle load karein ya apni PDFs drop karein. Pramaan unhe padhkar har rule check karta hai aur saboot dikhata hai.",
  task: "Background task",
  stepExtract: "Text nikaalna",
  stepChecks: "Pakki checking",
  stepReport: "Cited report",
  trapsTitle: "Rejection traps pakde gaye",
  trapsNone: "Koi rejection trap nahi mila.",
  passedTitle: "Checks pass hue",
  gateTitle: "Human-in-the-Loop Elicitation Gate",
  gatePaused: "Aapke confirmation ka intezaar",
  gateIntro: "Pramaan ko naam ya date mein conflict mila hai. Aapke confirm kiye bina yeh koi affidavit ya letter nahi banayega.",
  gateNameQ: "Aapka legal naam kaunsa hai?",
  gateSuggested: "suggested",
  gateFoundIn: "mila",
  gateRenewal: "Income Cert renewal steps shaamil karein",
  gateConfirm: "Confirm karke action plan banayein",
  gateDecline: "Kuch bhi draft na karein",
  declinedTitle: "Kuch draft nahi hua",
  declinedBody: "Aapne confirm nahi kiya, isliye Pramaan ruk gaya. Audit findings upar hain.",
  reopen: "Gate dobara kholein",
  noConflictTitle: "Kuch theek karne ki zaroorat nahi",
  noConflictBody: "Naam aur dates match karte hain, isliye affidavit nahi chahiye.",
  planTitle: "Action Checklist",
  renewalTitle: "Renewal Checklist",
  affidavitTitle: "Correction Affidavit (draft)",
  downloadMd: "Affidavit .md",
  downloadTxt: "Affidavit .txt",
  downloadPlan: "Poora plan .md",
  source: "Source",
  rulesSource: "Rules source",
  read: "Padha gaya",
  unreadable: "Padha nahi gaya",
  queued: "Queue mein",
  openPdf: "PDF kholein",
  pages: "pages",
  unverified: "UNVERIFIED",
  startOver: "Phir se shuru karein",
  errorTitle: "Kuch gadbad hui",
  confirmedAs: "Confirm kiya gaya legal naam",
  field_name: "Naam",
  field_income_inr: "Saalana family income",
  field_expiry_date: "Valid until",
  field_expiry_date_raw: "Valid until (jaisa likha hai)",
  field_cgpa: "CGPA",
  field_state: "State",
};

export const STRINGS: Record<Lang, Strings> = { en, hi, hinglish };
export type StringKey = keyof Strings;

export function fieldLabel(lang: Lang, field: string): string {
  const key = `field_${field}` as StringKey;
  return key in en ? STRINGS[lang][key] : field;
}

const SEVERITY: Record<Lang, Record<Severity, string>> = {
  en: { CRITICAL: "Critical", WARNING: "Warning", PASS: "Pass" },
  hi: { CRITICAL: "गंभीर", WARNING: "चेतावनी", PASS: "सही" },
  hinglish: { CRITICAL: "Critical", WARNING: "Warning", PASS: "Pass" },
};
export const severityLabel = (lang: Lang, s: Severity) => SEVERITY[lang][s];

const VERDICT: Record<Lang, Record<Verdict, string>> = {
  en: { READY: "Ready to submit", NEEDS_REVIEW: "Needs review", REJECTION_RISK: "Rejection risk" },
  hi: { READY: "जमा करने को तैयार", NEEDS_REVIEW: "जाँच ज़रूरी", REJECTION_RISK: "अस्वीकृति का ख़तरा" },
  hinglish: { READY: "Submit ke liye ready", NEEDS_REVIEW: "Review zaroori", REJECTION_RISK: "Rejection ka khatra" },
};
export const verdictLabel = (lang: Lang, v: Verdict) => VERDICT[lang][v];

const DOC_TYPE: Record<Lang, Record<DocType, string>> = {
  en: {
    scheme_rules: "Scheme rules",
    income_certificate: "Income certificate",
    marksheet: "Marksheet",
    domicile_certificate: "Domicile certificate",
    unknown: "Unrecognised document",
  },
  hi: {
    scheme_rules: "योजना नियम",
    income_certificate: "आय प्रमाणपत्र",
    marksheet: "मार्कशीट",
    domicile_certificate: "निवास प्रमाणपत्र",
    unknown: "अज्ञात दस्तावेज़",
  },
  hinglish: {
    scheme_rules: "Scheme rules",
    income_certificate: "Income certificate",
    marksheet: "Marksheet",
    domicile_certificate: "Domicile certificate",
    unknown: "Anjaan document",
  },
};
export const docTypeLabel = (lang: Lang, d: DocType) => DOC_TYPE[lang][d];

// ------------------------------------------------------------------ formatting

export function formatINR(n: number): string {
  return `₹${n.toLocaleString("en-IN")}`;
}

/** "2026-12-22" -> "22 Dec 2026" / "22 दिसंबर 2026". Unparseable input is shown as-is. */
export function formatDate(iso: string | number | null | undefined, lang: Lang): string {
  if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return String(iso ?? "—");
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(lang === "hi" ? "hi-IN" : "en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

export function formatValue(field: string, value: string | number | null, lang: Lang): string {
  if (value === null) return "—";
  if (field === "income_inr" && typeof value === "number") return formatINR(value);
  if (field === "expiry_date") return formatDate(value, lang);
  return String(value);
}

// ------------------------------------------------------------------ findings

export interface LocalizedFinding {
  title: string;
  detail: string;
}

type P = Record<string, string | number | string[] | null | undefined>;

export function localizeFinding(f: Finding, lang: Lang): LocalizedFinding {
  const p: P = f.params ?? {};
  const num = (k: string) => (typeof p[k] === "number" ? (p[k] as number) : NaN);
  const date = (k: string) => formatDate(p[k] as string, lang);
  const variants = Array.isArray(p.variants) ? p.variants.map((v) => `“${v}”`).join(" vs ") : "";
  const file = String(p.filename ?? f.evidence[0]?.filename ?? "");

  const L: Record<string, Partial<Record<Lang, LocalizedFinding>>> = {
    NEAR_EXPIRY: {
      en: {
        title: "Certificate expires too soon",
        detail: `${file} is valid until ${date("expiry_date")}: only ${num("days_beyond_cutoff")} days after the ${date("cutoff_date")} cutoff. The rule needs ${num("min_days")} days, so it must be valid until ${date("required_valid_until")}.`,
      },
      hi: {
        title: "प्रमाणपत्र जल्दी समाप्त हो रहा है",
        detail: `${file} सिर्फ़ ${date("expiry_date")} तक मान्य है, यानी अंतिम तिथि ${date("cutoff_date")} के बाद केवल ${num("days_beyond_cutoff")} दिन। नियम के अनुसार ${num("min_days")} दिन चाहिए, यानी ${date("required_valid_until")} तक मान्य होना चाहिए।`,
      },
      hinglish: {
        title: "Certificate jaldi expire ho raha hai",
        detail: `${file} sirf ${date("expiry_date")} tak valid hai, yaani last date ${date("cutoff_date")} ke baad sirf ${num("days_beyond_cutoff")} din. Rule ke hisaab se ${num("min_days")} din chahiye, yaani ${date("required_valid_until")} tak valid hona chahiye.`,
      },
    },
    EXPIRED: {
      en: { title: "Certificate already expired", detail: `${file} expired on ${date("expiry_date")}, before the ${date("cutoff_date")} cutoff.` },
      hi: { title: "प्रमाणपत्र की अवधि समाप्त", detail: `${file} की वैधता ${date("expiry_date")} को समाप्त हो चुकी है, जो अंतिम तिथि ${date("cutoff_date")} से पहले है।` },
      hinglish: { title: "Certificate expire ho chuka hai", detail: `${file} ${date("expiry_date")} ko expire ho gaya, jo last date ${date("cutoff_date")} se pehle hai.` },
    },
    VALID: {
      en: { title: "Certificate validity OK", detail: `${file} is valid until ${date("expiry_date")} (${num("days_beyond_cutoff")} days after the cutoff).` },
      hi: { title: "प्रमाणपत्र मान्य है", detail: `${file} ${date("expiry_date")} तक मान्य है (अंतिम तिथि के ${num("days_beyond_cutoff")} दिन बाद तक)।` },
      hinglish: { title: "Certificate valid hai", detail: `${file} ${date("expiry_date")} tak valid hai (last date ke ${num("days_beyond_cutoff")} din baad tak).` },
    },
    NAME_DRIFT: {
      en: { title: "Name differs across documents", detail: `${variants}. The rule needs an exact match; initials count as a mismatch.` },
      hi: { title: "दस्तावेज़ों में नाम अलग है", detail: `${variants}। नियम के अनुसार नाम हूबहू मेल खाना चाहिए; initials भी अंतर माने जाते हैं।` },
      hinglish: { title: "Documents mein naam alag hai", detail: `${variants}. Rule ke hisaab se naam bilkul same hona chahiye; initials bhi mismatch maane jaate hain.` },
    },
    NAME_MISMATCH: {
      en: { title: "Names do not match", detail: `${variants}. Check that every document belongs to the same student.` },
      hi: { title: "नाम मेल नहीं खाते", detail: `${variants}। जाँचें कि सभी दस्तावेज़ एक ही छात्र के हैं।` },
      hinglish: { title: "Naam match nahi karte", detail: `${variants}. Check karein ki saare documents ek hi student ke hain.` },
    },
    NAME_MATCH: {
      en: { title: "Name matches everywhere", detail: variants },
      hi: { title: "नाम हर जगह एक जैसा है", detail: variants },
      hinglish: { title: "Naam har jagah same hai", detail: variants },
    },
    INCOME_WITHIN_LIMIT: {
      en: { title: "Income within limit", detail: `${formatINR(num("income_inr"))} is under the ${formatINR(num("limit_inr"))} limit (margin ${formatINR(num("margin_inr"))}).` },
      hi: { title: "आय सीमा के अंदर", detail: `${formatINR(num("income_inr"))}, सीमा ${formatINR(num("limit_inr"))} से कम है (अंतर ${formatINR(num("margin_inr"))})।` },
      hinglish: { title: "Income limit ke andar", detail: `${formatINR(num("income_inr"))}, limit ${formatINR(num("limit_inr"))} se kam hai (margin ${formatINR(num("margin_inr"))}).` },
    },
    INCOME_EXCEEDS_LIMIT: {
      en: { title: "Income over the limit", detail: `${formatINR(num("income_inr"))} is over the ${formatINR(num("limit_inr"))} limit by ${formatINR(-num("margin_inr"))}.` },
      hi: { title: "आय सीमा से अधिक", detail: `${formatINR(num("income_inr"))}, सीमा ${formatINR(num("limit_inr"))} से ${formatINR(-num("margin_inr"))} अधिक है।` },
      hinglish: { title: "Income limit se zyada", detail: `${formatINR(num("income_inr"))}, limit ${formatINR(num("limit_inr"))} se ${formatINR(-num("margin_inr"))} zyada hai.` },
    },
    CGPA_OK: {
      en: { title: "Academic merit met", detail: `CGPA ${p.cgpa} meets the minimum of ${p.min_cgpa}.` },
      hi: { title: "शैक्षणिक योग्यता पूरी", detail: `CGPA ${p.cgpa}, न्यूनतम ${p.min_cgpa} से ज़्यादा है।` },
      hinglish: { title: "Academic merit poora", detail: `CGPA ${p.cgpa}, minimum ${p.min_cgpa} se zyada hai.` },
    },
    CGPA_BELOW_MINIMUM: {
      en: { title: "CGPA below minimum", detail: `CGPA ${p.cgpa} is below the minimum of ${p.min_cgpa}.` },
      hi: { title: "CGPA न्यूनतम से कम", detail: `CGPA ${p.cgpa}, न्यूनतम ${p.min_cgpa} से कम है।` },
      hinglish: { title: "CGPA minimum se kam", detail: `CGPA ${p.cgpa}, minimum ${p.min_cgpa} se kam hai.` },
    },
  };

  const hit = L[f.code]?.[lang];
  if (hit && !/NaN|undefined/.test(hit.detail)) return hit;
  // No translation (or missing params): show the engine's English message rather than guess.
  const title = f.code
    .toLowerCase()
    .split("_")
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(" ");
  return { title, detail: f.message };
}

/** Hindi-locale safe text for ActionItem. */
export function actionText(item: { en: string; hi: string; hinglish: string }, lang: Lang): string {
  return item[lang];
}
