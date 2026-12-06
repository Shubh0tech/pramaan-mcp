---
name: scholarship-audit
description: Run an evidence-first eligibility audit of an Indian scholarship application bundle with the Pramaan MCP tools, and report only cited, code-computed findings.
---

# Scholarship Audit

Use this when a student wants to know whether their scholarship documents will pass
verification (NSP-style schemes: scheme rules PDF + income certificate + marksheet +
domicile certificate).

## Steps

1. **Submit.** Call `submit_audit_bundle` with the PDFs (`file_paths`, uploaded `files`, or
   `use_demo_bundle: true`). Keep the returned `task_id`.
2. **Poll.** Call `get_audit_status` until `state` is `completed` (or `failed`). Tell the user
   the `stage` while it runs; do not guess the result early.
3. **Report.** Lead with the `verdict` (`READY`, `NEEDS_REVIEW`, `REJECTION_RISK`). Then list
   every non-PASS finding, most severe first, each as:
   `[SEVERITY] message — filename, Page N, Clause X.Y`
4. **Gate.** If `requires_elicitation` is true, offer `draft_correction_pack`. Do not write an
   affidavit, appeal letter or "corrected" document yourself.

## Rules

- Numbers, dates and name comparisons come from the report. Never recompute or round them.
- Quote a clause only from `rule_citation.clause_text`. If a citation is `UNVERIFIED`, say
  "UNVERIFIED — the scheme PDF does not contain this clause" and do not paraphrase a rule.
- Income limit is inclusive: exactly INR 2,50,000 passes, INR 2,50,001 fails (Clause 2.1).
- Validity is measured from the cutoff date (2026-12-10) and needs the scheme's minimum
  buffer (30 days, Clause 3.2). 12 days left is a CRITICAL trap even though it has not expired.
- Files listed in `parse_errors` were not audited. Say so and ask for a readable copy.
