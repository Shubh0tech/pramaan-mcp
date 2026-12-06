/**
 * Multilingual (English, Hindi, Tamil, Telugu, Bengali, Marathi) action plan and correction-affidavit DRAFT.
 *
 * This module is only reachable with a HumanConfirmation, which index.ts obtains through MCP
 * Elicitation. It never invents facts: every line is built from AuditReport findings and
 * their citations. Personal details that the documents do not contain are left as blanks.
 */

import {
  addDays,
  type AuditReport,
  type CitationOrUnverified,
  type Finding,
  formatCitation,
  normalizeName,
  UNVERIFIED,
} from "./auditor.js";

export interface HumanConfirmation {
  confirmed_legal_name: string;
  include_renewal_checklist: boolean;
}

/** The languages every action item and disclaimer is written in. */
export const PLAN_LANGS = ["en", "hi", "ta", "te", "bn", "mr"] as const;
export type PlanLang = (typeof PLAN_LANGS)[number];
type Texts = Record<PlanLang, string>;

/** Where a rule was read, kept structured so a UI can localise it and link to the page. */
export interface CitationRef {
  filename: string;
  page_number: number;
  clause_id: string;
}

export interface ActionItem extends Texts {
  /** English citation string (or UNVERIFIED), for plain-text exports. */
  citation: string;
  ref: CitationRef | null;
}

export interface CorrectionPack {
  confirmed_legal_name: string;
  action_plan: ActionItem[];
  renewal_checklist: ActionItem[];
  affidavit_markdown: string | null;
  disclaimer: Texts;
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

/** The word "Page" in each language, for "file (Page N)" references inside action text. */
export const PAGE_WORD: Texts = { en: "Page", hi: "पृष्ठ", ta: "பக்கம்", te: "పేజీ", bn: "পৃষ্ঠা", mr: "पान" };

function refOf(c: CitationOrUnverified): CitationRef | null {
  return c === UNVERIFIED ? null : { filename: c.filename, page_number: c.page_number, clause_id: c.clause_id };
}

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
  const ref = refOf(f.rule_citation);
  switch (f.code) {
    case "NAME_DRIFT":
    case "NAME_MISMATCH": {
      const others = f.evidence.filter((e) => normalizeName(String(e.value)) !== normalizeName(legalName));
      if (others.length === 0) return null;
      const list = (l: PlanLang) =>
        others.map((e) => `"${e.value}" (${e.filename}, ${PAGE_WORD[l]} ${e.page_number})`).join(", ");
      const n = legalName;
      return {
        en: `Get these documents corrected to your legal name "${n}": ${list("en")}. Until then, attach a notarised affidavit stating both names belong to you.`,
        hi: `इन दस्तावेज़ों में नाम अपने कानूनी नाम "${n}" के अनुसार ठीक करवाएँ: ${list("hi")}। तब तक एक नोटरी से सत्यापित शपथ-पत्र लगाएँ कि दोनों नाम आपके ही हैं।`,
        ta: `இந்த ஆவணங்களில் உள்ள பெயரை உங்கள் சட்டப்பூர்வ பெயரான "${n}" என்று திருத்திக்கொள்ளுங்கள்: ${list("ta")}. அதுவரை, இரண்டு பெயர்களும் உங்களுடையதே என்று கூறும் நோட்டரி சான்றளித்த உறுதிமொழிப் பத்திரத்தை இணைக்கவும்.`,
        te: `ఈ పత్రాలలో మీ పేరును మీ చట్టబద్ధమైన పేరు "${n}" గా సరిచేయించుకోండి: ${list("te")}. అప్పటివరకు, రెండు పేర్లూ మీవే అని తెలిపే నోటరీ ధృవీకరించిన ప్రమాణ పత్రాన్ని జత చేయండి.`,
        bn: `এই নথিগুলিতে আপনার নাম আপনার আইনি নাম "${n}" অনুযায়ী সংশোধন করান: ${list("bn")}। ততদিন পর্যন্ত, দুটি নামই আপনার, এই মর্মে নোটারি-প্রত্যয়িত একটি হলফনামা সংযুক্ত করুন।`,
        mr: `या कागदपत्रांतील नाव तुमच्या कायदेशीर नावाप्रमाणे "${n}" असे दुरुस्त करून घ्या: ${list("mr")}. तोपर्यंत, दोन्ही नावे तुमचीच आहेत असे सांगणारे नोटरीकृत प्रतिज्ञापत्र जोडा.`,
        citation,
        ref,
      };
    }
    case "NEAR_EXPIRY":
    case "EXPIRED": {
      const ev = f.evidence[0];
      const where = (l: PlanLang) => (ev ? `${ev.filename} (${PAGE_WORD[l]} ${ev.page_number})` : "");
      const d = minDays;
      return {
        en: `Renew ${ev ? where("en") : "the certificate"} now. ${f.message}`,
        hi: `${where("hi") || "प्रमाणपत्र"} का तुरंत नवीनीकरण करवाएँ। यह प्रमाणपत्र अंतिम तिथि के बाद ज़रूरी ${d} दिनों तक मान्य नहीं है।`,
        ta: `${where("ta") || "சான்றிதழை"} உடனே புதுப்பிக்கவும். இந்தச் சான்றிதழ் கடைசி தேதிக்குப் பிறகு தேவையான ${d} நாட்கள் வரை செல்லுபடியாகாது.`,
        te: `${where("te") || "ధృవపత్రాన్ని"} వెంటనే పునరుద్ధరించుకోండి. ఈ ధృవపత్రం చివరి తేదీ తర్వాత అవసరమైన ${d} రోజుల వరకు చెల్లుబాటులో ఉండదు.`,
        bn: `${where("bn") || "শংসাপত্রটি"} এখনই নবীকরণ করান। এই শংসাপত্রটি শেষ তারিখের পরে প্রয়োজনীয় ${d} দিন পর্যন্ত বৈধ নয়।`,
        mr: `${where("mr") || "प्रमाणपत्राचे"} लगेच नूतनीकरण करून घ्या. हे प्रमाणपत्र अंतिम तारखेनंतर आवश्यक ${d} दिवसांपर्यंत वैध नाही.`,
        citation,
        ref,
      };
    }
    case "INCOME_EXCEEDS_LIMIT":
      return {
        en: `${f.message} You are not eligible under this clause unless the income certificate is wrong; if it is, ask the issuing office to correct it.`,
        hi: "आपकी पारिवारिक आय सीमा से अधिक है। यदि आय प्रमाणपत्र में गलती है, तो जारी करने वाले कार्यालय से उसे ठीक करवाएँ।",
        ta: "உங்கள் குடும்ப வருமானம் வரம்பை மீறுகிறது. வருமானச் சான்றிதழில் பிழை இருந்தால், அதை வழங்கிய அலுவலகத்தில் திருத்திக்கொள்ளுங்கள்.",
        te: "మీ కుటుంబ ఆదాయం పరిమితిని మించింది. ఆదాయ ధృవపత్రంలో తప్పు ఉంటే, జారీ చేసిన కార్యాలయంలో దాన్ని సరిచేయించుకోండి.",
        bn: "আপনার পারিবারিক আয় সীমা ছাড়িয়ে গেছে। আয়ের শংসাপত্রে ভুল থাকলে, যে অফিস এটি দিয়েছে সেখান থেকে সংশোধন করান।",
        mr: "तुमचे कौटुंबिक उत्पन्न मर्यादेपेक्षा जास्त आहे. उत्पन्न प्रमाणपत्रात चूक असल्यास, ते देणाऱ्या कार्यालयाकडून दुरुस्त करून घ्या.",
        citation,
        ref,
      };
    case "INCOME_CERTIFICATE_MISSING":
    case "DOMICILE_CERTIFICATE_MISSING":
      return {
        en: `${f.message} Obtain it from the competent authority and add it to the bundle.`,
        hi: "ज़रूरी प्रमाणपत्र नहीं मिला। सक्षम अधिकारी से बनवाकर आवेदन में जोड़ें।",
        ta: "தேவையான சான்றிதழ் கிடைக்கவில்லை. உரிய அதிகாரியிடம் பெற்று விண்ணப்பத்துடன் சேர்க்கவும்.",
        te: "అవసరమైన ధృవపత్రం కనబడలేదు. సంబంధిత అధికారి నుండి పొంది దరఖాస్తుకు జత చేయండి.",
        bn: "প্রয়োজনীয় শংসাপত্রটি পাওয়া যায়নি। উপযুক্ত কর্তৃপক্ষের কাছ থেকে সংগ্রহ করে আবেদনে যোগ করুন।",
        mr: "आवश्यक प्रमाणपत्र आढळले नाही. सक्षम अधिकाऱ्याकडून मिळवून अर्जात जोडा.",
        citation,
        ref,
      };
    default:
      return null;
  }
}

function renewalChecklist(report: AuditReport): ActionItem[] {
  const expiring = report.findings.filter((f) => f.code === "NEAR_EXPIRY" || f.code === "EXPIRED");
  if (expiring.length === 0) return [];
  const v = addDays(report.rules.cutoff_date, report.rules.min_validity_days);
  const citation = formatCitation(expiring[0].rule_citation);
  const ref = refOf(expiring[0].rule_citation);
  const steps: Texts[] = [
    {
      en: "Apply for renewal at the issuing office (Tehsil / e-District portal) as soon as possible.",
      hi: "जारी करने वाले कार्यालय (तहसील / ई-डिस्ट्रिक्ट पोर्टल) पर जल्द से जल्द नवीनीकरण के लिए आवेदन करें।",
      ta: "சான்றிதழ் வழங்கிய அலுவலகத்தில் (வட்டாட்சியர் அலுவலகம் / இ-மாவட்ட இணையதளம்) விரைவில் புதுப்பிக்க விண்ணப்பிக்கவும்.",
      te: "ధృవపత్రం జారీ చేసిన కార్యాలయంలో (తహసీల్ / ఇ-డిస్ట్రిక్ట్ పోర్టల్) వీలైనంత త్వరగా పునరుద్ధరణకు దరఖాస్తు చేయండి.",
      bn: "যে অফিস শংসাপত্রটি দিয়েছে সেখানে (তহসিল / ই-ডিস্ট্রিক্ট পোর্টাল) যত তাড়াতাড়ি সম্ভব নবীকরণের আবেদন করুন।",
      mr: "प्रमाणपत्र देणाऱ्या कार्यालयात (तहसील / ई-डिस्ट्रिक्ट पोर्टल) शक्य तितक्या लवकर नूतनीकरणासाठी अर्ज करा.",
    },
    {
      en: "Carry the old certificate, an ID proof, a fresh self-declaration of family income, and passport photos.",
      hi: "पुराना प्रमाणपत्र, पहचान पत्र, पारिवारिक आय का नया स्व-घोषणा पत्र और पासपोर्ट फ़ोटो साथ रखें।",
      ta: "பழைய சான்றிதழ், அடையாளச் சான்று, குடும்ப வருமானம் குறித்த புதிய சுய அறிவிப்பு, பாஸ்போர்ட் அளவு புகைப்படங்கள் ஆகியவற்றை எடுத்துச் செல்லுங்கள்.",
      te: "పాత ధృవపత్రం, గుర్తింపు పత్రం, కుటుంబ ఆదాయంపై కొత్త స్వీయ ప్రకటన, పాస్‌పోర్ట్ సైజు ఫోటోలు వెంట తీసుకెళ్లండి.",
      bn: "পুরোনো শংসাপত্র, পরিচয়পত্র, পারিবারিক আয়ের নতুন স্ব-ঘোষণাপত্র এবং পাসপোর্ট সাইজের ছবি সঙ্গে রাখুন।",
      mr: "जुने प्रमाणपत्र, ओळखपत्र, कौटुंबिक उत्पन्नाचे नवे स्वयंघोषणापत्र आणि पासपोर्ट आकाराचे फोटो सोबत ठेवा.",
    },
    {
      en: `Make sure the renewed certificate is issued in your legal name and that it is valid until at least ${v}.`,
      hi: `ध्यान रखें कि नया प्रमाणपत्र आपके कानूनी नाम पर बने और कम से कम ${v} तक मान्य हो।`,
      ta: `புதிய சான்றிதழ் உங்கள் சட்டப்பூர்வ பெயரில் வழங்கப்படுவதையும், குறைந்தது ${v} வரை செல்லுபடியாவதையும் உறுதிசெய்யுங்கள்.`,
      te: `కొత్త ధృవపత్రం మీ చట్టబద్ధమైన పేరుతో జారీ అయ్యేలా, కనీసం ${v} వరకు చెల్లుబాటులో ఉండేలా చూసుకోండి.`,
      bn: `নিশ্চিত করুন যে নতুন শংসাপত্রটি আপনার আইনি নামে জারি হয় এবং অন্তত ${v} পর্যন্ত বৈধ থাকে।`,
      mr: `नवे प्रमाणपत्र तुमच्या कायदेशीर नावाने दिले जाईल आणि किमान ${v} पर्यंत वैध असेल याची खात्री करा.`,
    },
    {
      en: "Upload the renewed certificate and keep the acknowledgement receipt until the scholarship is sanctioned.",
      hi: "नया प्रमाणपत्र अपलोड करें और छात्रवृत्ति स्वीकृत होने तक पावती रसीद संभालकर रखें।",
      ta: "புதுப்பிக்கப்பட்ட சான்றிதழைப் பதிவேற்றி, உதவித்தொகை அனுமதிக்கப்படும் வரை ஒப்புகைச் சீட்டைப் பத்திரமாக வைத்திருங்கள்.",
      te: "కొత్త ధృవపత్రాన్ని అప్‌లోడ్ చేసి, ఉపకార వేతనం మంజూరయ్యే వరకు రసీదును జాగ్రత్తగా ఉంచుకోండి.",
      bn: "নবীকৃত শংসাপত্রটি আপলোড করুন এবং বৃত্তি মঞ্জুর না হওয়া পর্যন্ত প্রাপ্তিস্বীকার রসিদটি রেখে দিন।",
      mr: "नूतनीकृत प्रमाणपत्र अपलोड करा आणि शिष्यवृत्ती मंजूर होईपर्यंत पोचपावती जपून ठेवा.",
    },
  ];
  return steps.map((t) => ({ ...t, citation, ref }));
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
      ta: "நீங்கள் பதிவேற்றிய திட்ட விதிகளுடன் ஆவணங்களை பிரமாண் சரிபார்க்கிறது. எந்த நடவடிக்கைக்கும் முன் உதவித்தொகை அலுவலகத்தில் உறுதிப்படுத்திக்கொள்ளுங்கள்.",
      te: "మీరు అప్‌లోడ్ చేసిన పథకం నియమాలతో ప్రమాణ్ పత్రాలను సరిచూస్తుంది. ఏ చర్య తీసుకునే ముందైనా ఉపకార వేతన కార్యాలయంతో నిర్ధారించుకోండి.",
      bn: "আপনার আপলোড করা প্রকল্পের নিয়মের সঙ্গে প্রমাণ নথিগুলি মিলিয়ে দেখে। কোনো পদক্ষেপ নেওয়ার আগে বৃত্তি অফিসের সঙ্গে নিশ্চিত হয়ে নিন।",
      mr: "तुम्ही अपलोड केलेल्या योजनेच्या नियमांनुसार प्रमाण कागदपत्रे तपासते. कोणतीही कृती करण्यापूर्वी शिष्यवृत्ती कार्यालयाकडून खात्री करून घ्या.",
    },
  };
}

const PLAN_HEADINGS: Record<PlanLang, { plan: string; renewal: string; none: string; source: string }> = {
  en: { plan: "Action Plan", renewal: "Renewal Checklist", none: "No corrective action needed.", source: "Source" },
  hi: { plan: "कार्य योजना", renewal: "नवीनीकरण सूची", none: "कोई सुधार ज़रूरी नहीं।", source: "स्रोत" },
  ta: { plan: "செயல் திட்டம்", renewal: "புதுப்பித்தல் பட்டியல்", none: "திருத்தம் எதுவும் தேவையில்லை.", source: "ஆதாரம்" },
  te: { plan: "కార్యాచరణ ప్రణాళిక", renewal: "పునరుద్ధరణ జాబితా", none: "ఎలాంటి సవరణ అవసరం లేదు.", source: "ఆధారం" },
  bn: { plan: "কর্মপরিকল্পনা", renewal: "নবীকরণ তালিকা", none: "কোনো সংশোধনের প্রয়োজন নেই।", source: "উৎস" },
  mr: { plan: "कृती आराखडा", renewal: "नूतनीकरण यादी", none: "कोणतीही दुरुस्ती आवश्यक नाही.", source: "स्रोत" },
};

/**
 * Markdown export in English plus one Indian language (Hindi by default). Citations stay in
 * English because they quote the scheme PDF verbatim.
 */
export function correctionPackToMarkdown(pack: CorrectionPack, lang: PlanLang = "hi"): string {
  const second: PlanLang = lang === "en" ? "hi" : lang;
  const h = PLAN_HEADINGS[second];
  const list = (items: ActionItem[]) =>
    items.map((a, i) => `${i + 1}. ${a.en}\n   ${a[second]}\n   _Source / ${h.source}: ${a.citation}_`).join("\n");
  const parts = [
    `# Pramaan Action Plan — ${pack.confirmed_legal_name}`,
    "",
    `## Action Plan / ${h.plan}`,
    "",
    pack.action_plan.length ? list(pack.action_plan) : `No corrective action needed. / ${h.none}`,
  ];
  if (pack.renewal_checklist.length) {
    parts.push("", `## Renewal Checklist / ${h.renewal}`, "", list(pack.renewal_checklist));
  }
  if (pack.affidavit_markdown) parts.push("", "---", "", pack.affidavit_markdown);
  parts.push("", `_${pack.disclaimer.en}_`, `_${pack.disclaimer[second]}_`, "");
  return parts.join("\n");
}
