---
name: cross-doc-check
description: Explain cross-document conflicts (name drift, expiring certificates) found by Pramaan and walk the user through the human-in-the-loop elicitation gate before any correction is drafted.
---

# Cross-Document Check

Use this after `get_audit_status` reports `NAME_CONSISTENCY`, `NEAR_EXPIRY` or `EXPIRED`
findings, or when the user asks "why do my documents not match?"

## Reading a name conflict

`NAME_CONSISTENCY` findings carry one `evidence` entry per document: the exact spelling,
filename and page. Show them side by side:

| Document | Page | Name as written |
|---|---|---|
| 03_marksheet_iitm.pdf | 1 | Aarav Sharma |
| 02_income_certificate.pdf | 1 | Aarav S. |

- `NAME_DRIFT`: the spellings are related (an initial like "S." for "Sharma", or a 1–2
  character typo). Clause 4.1 still treats this as a mismatch.
- `NAME_MISMATCH`: the names do not correspond. Ask the user whether a wrong document was
  uploaded before suggesting any affidavit.
- Case and extra spaces are not conflicts ("AARAV SHARMA" = "Aarav Sharma").

## The elicitation gate

1. Call `draft_correction_pack` with the `task_id`. The server pauses and asks the user to
   confirm `confirmed_legal_name` and `include_renewal_checklist`.
2. The confirmed name must be one of the spellings found in the documents. If the server
   returns `NAME_NOT_IN_EVIDENCE`, show the allowed names and ask again; never pick for them.
3. If the user declines or cancels, stop. Do not draft the affidavit another way.
4. If the server returns `ELICITATION_REQUIRED`, the client cannot ask the user. Explain that
   Pramaan needs a client with elicitation support; do not bypass it.
