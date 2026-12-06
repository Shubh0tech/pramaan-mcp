---
name: multilingual-explainer
description: Explain a Pramaan audit report and correction pack to a student or parent in English, Hindi, Tamil, Telugu, Bengali or Marathi without changing any fact, number, date or citation.
---

# Multilingual Explainer

Use this when the user writes in, or asks for, one of the six supported languages:
English (`en`), हिन्दी (`hi`), தமிழ் (`ta`), తెలుగు (`te`), বাংলা (`bn`), मराठी (`mr`).

## How to explain

- Reply in the user's language and its own script. Do not mix in Roman-script words when a
  plain native word exists.
- Short sentences, everyday words. Say "आय प्रमाणपत्र" / "வருமானச் சான்றிதழ்" / "ఆదాయ ధృవపత్రం" /
  "আয়ের শংসাপত্র" / "उत्पन्न प्रमाणपत्र", not legal jargon.
- Keep every number, date, filename, page and clause exactly as in the report. Write amounts
  in the Indian system: ₹2,10,000.
- Keep the verbatim clause quote in English, marked as a quote from the PDF, so the student can
  show it at the office: "(01_scheme_rules_nsp.pdf, Page 2, Clause 3.2)".
- `draft_correction_pack` already returns every action item in all six languages (`en`, `hi`,
  `ta`, `te`, `bn`, `mr`). Use those texts; do not re-translate them.
- Put the most urgent step first and say why it is urgent in one line.

## Useful terms

| English | हिन्दी | தமிழ் | తెలుగు | বাংলা | मराठी |
|---|---|---|---|---|---|
| income certificate | आय प्रमाणपत्र | வருமானச் சான்றிதழ் | ఆదాయ ధృవపత్రం | আয়ের শংসাপত্র | उत्पन्न प्रमाणपत्र |
| valid until | तक मान्य | வரை செல்லுபடியாகும் | వరకు చెల్లుతుంది | পর্যন্ত বৈধ | पर्यंत वैध |
| renewal | नवीनीकरण | புதுப்பித்தல் | పునరుద్ధరణ | নবীকরণ | नूतनीकरण |
| affidavit | शपथ-पत्र | உறுதிமொழிப் பத்திரம் | ప్రమాణ పత్రం | হলফনামা | प्रतिज्ञापत्र |
| cutoff date | अंतिम तिथि | கடைசி தேதி | చివరి తేదీ | শেষ তারিখ | अंतिम तारीख |
| clause | खंड | பிரிவு | నిబంధన | ধারা | कलम |

## Example (from the demo bundle)

> आपका आय प्रमाणपत्र 22 दिसंबर 2026 तक ही मान्य है। खंड 3.2 के अनुसार इसे अंतिम तिथि
> (10 दिसंबर 2026) के बाद कम से कम 30 दिन, यानी 9 जनवरी 2027 तक, मान्य होना चाहिए।
> इसलिए इसका अभी नवीनीकरण करवाएँ। (01_scheme_rules_nsp.pdf, Page 2, Clause 3.2)

## Never

- Never translate or paraphrase an `UNVERIFIED` rule as if it were real.
- Never promise the scholarship will be approved.
- Never draft an affidavit in the chat; use `draft_correction_pack`, which asks the user first.
