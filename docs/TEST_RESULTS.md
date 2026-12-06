# Pramaan — Test Results

Generated 2026-12-06 17:47 UTC by `npm run test:report` on Node v24.18.1, win32.

| Suite | Passed | Failed |
|---|---:|---:|
| Pytest (parser, demo pack, edge-case PDFs) | 64 | 0 |
| Vitest (auditor, MCP server, tasks, edge cases, web bridge, viewer) | 98 | 0 |
| **Total** | **162** | **0** |

- Type checks (tests + web): pass
- Production build (MCP server + web app): pass

## Every test

### `tests/py/test_audit_repo.py` (16)

- ✅ test_detects_secrets[anthropic]
- ✅ test_detects_secrets[google]
- ✅ test_detects_secrets[github]
- ✅ test_detects_secrets[aws]
- ✅ test_detects_secrets[private-key]
- ✅ test_detects_secrets[hardcoded]
- ✅ test_detects_checksum_valid_aadhaar_but_not_random_digits
- ✅ test_detects_pan_email_and_mobile
- ✅ test_allows_github_noreply_addresses
- ✅ test_allows_safe_emails_and_demo_ids
- ✅ test_flags_secret_file_names[.env]
- ✅ test_flags_secret_file_names[web-app/.env.local]
- ✅ test_flags_secret_file_names[keys/server.pem]
- ✅ test_flags_secret_file_names[id_rsa]
- ✅ test_flags_secret_file_names[credentials.json]
- ✅ test_repository_is_clean

### `tests/py/test_demo_pack_pages.py` (11)

- ✅ test_no_demo_page_is_blank[01_scheme_rules_nsp.pdf]
- ✅ test_no_demo_page_is_blank[02_income_certificate.pdf]
- ✅ test_no_demo_page_is_blank[03_marksheet_iitm.pdf]
- ✅ test_no_demo_page_is_blank[04_domicile_cert.pdf]
- ✅ test_scheme_page_3_has_section_3_clauses
- ✅ test_cited_clauses_are_on_the_cited_page[2.1-1-must not exceed INR 250,000]
- ✅ test_cited_clauses_are_on_the_cited_page[3.2-2-at least 30 days beyond]
- ✅ test_cited_clauses_are_on_the_cited_page[3.3-2-domicile certificate]
- ✅ test_cited_clauses_are_on_the_cited_page[4.1-3-must match exactly]
- ✅ test_cited_clauses_are_on_the_cited_page[5.1-3-minimum CGPA of 6.0]
- ✅ test_note_box_does_not_leak_into_clause_text

### `tests/py/test_edge_cases.py` (7)

- ✅ test_blank_scan_has_pages_but_no_text
- ✅ test_blank_scan_in_bundle_does_not_block_other_files
- ✅ test_malformed_date_is_kept_raw_and_not_normalised
- ✅ test_boundary_incomes_parse_from_indian_format[edge_income_exact_limit.pdf-250000]
- ✅ test_boundary_incomes_parse_from_indian_format[edge_income_one_over.pdf-250001]
- ✅ test_other_scheme_is_parsed_verbatim_without_inventing_rules
- ✅ test_unrelated_text_pdf_is_classified_unknown

### `tests/py/test_parser.py` (30)

- ✅ test_generator_writes_four_pdfs
- ✅ test_generator_is_reproducible
- ✅ test_every_demo_pdf_is_multi_page_and_marked_synthetic
- ✅ test_doc_types_are_classified
- ✅ test_scheme_clauses_land_on_correct_pages
- ✅ test_clause_text_is_verbatim_and_unwrapped
- ✅ test_clause_parser_stops_at_footer_boilerplate
- ✅ test_income_certificate_fields_and_pages
- ✅ test_fathers_name_is_not_taken_as_applicant_name
- ✅ test_marksheet_and_domicile_fields
- ✅ test_parse_indian_amount[2,10,000-210000]
- ✅ test_parse_indian_amount[250,000-250000]
- ✅ test_parse_indian_amount[250001-250001]
- ✅ test_parse_indian_amount[2,50,000-250000]
- ✅ test_parse_indian_amount[abc-None]
- ✅ test_normalize_date[2026-12-22-2026-12-22]
- ✅ test_normalize_date[22-12-2026-2026-12-22]
- ✅ test_normalize_date[22/12/2026-2026-12-22]
- ✅ test_normalize_date[2026-02-30-None]
- ✅ test_normalize_date[31/13/2026-None]
- ✅ test_normalize_date[Dec 22 2026-None]
- ✅ test_malformed_date_keeps_raw_value
- ✅ test_missing_file_raises_typed_error
- ✅ test_zero_byte_file_is_empty
- ✅ test_non_pdf_bytes_rejected
- ✅ test_corrupt_pdf_raises_typed_error
- ✅ test_blank_scanned_pdf_is_empty
- ✅ test_bundle_reports_errors_without_losing_good_files
- ✅ test_cli_outputs_json_bundle
- ✅ test_cli_without_args_is_usage_error

### `tests/ts/auditor.test.ts` (36)

- ✅ checkIncomeSlab (Clause 2.1) › passes exactly at the INR 250,000 limit
- ✅ checkIncomeSlab (Clause 2.1) › fails at INR 250,001 (one rupee over)
- ✅ checkIncomeSlab (Clause 2.1) › reports the margin for the demo income of INR 210,000
- ✅ checkIncomeSlab (Clause 2.1) › treats null as missing, never as zero
- ✅ checkIncomeSlab (Clause 2.1) › treats undefined as missing, never as zero
- ✅ checkIncomeSlab (Clause 2.1) › treats NaN as missing, never as zero
- ✅ checkIncomeSlab (Clause 2.1) › treats -5 as missing, never as zero
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › catches the demo trap: valid until 2026-12-22 is only 12 days
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › passes at exactly 30 days (2027-01-09)
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › fails at 29 days (2027-01-08)
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › flags a certificate expiring on the cutoff day itself
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › marks an already-expired certificate as EXPIRED
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › does not guess on malformed date 2026-02-30
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › does not guess on malformed date 22/12/2026
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › does not guess on malformed date next year
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › warns when the date is missing
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › honours a custom cutoff and buffer, and is unaffected by leap years
- ✅ checkExpiryBuffer (Clause 3.2, cutoff 2026-12-10, 30 days) › rejects an invalid cutoff instead of comparing against garbage
- ✅ checkNameConsistency (Clause 4.1) › passes identical names, ignoring case and extra spaces
- ✅ checkNameConsistency (Clause 4.1) › flags the demo initial drift 'Aarav S.' vs 'Aarav Sharma' as CRITICAL
- ✅ checkNameConsistency (Clause 4.1) › flags a one-letter spelling variation as drift
- ✅ checkNameConsistency (Clause 4.1) › flags unrelated names as a mismatch
- ✅ checkNameConsistency (Clause 4.1) › warns when no name was found
- ✅ citeSchemeClause › returns filename, page and verbatim clause text
- ✅ citeSchemeClause › returns UNVERIFIED for a clause that does not exist, or with no scheme
- ✅ citeSchemeClause › does not match a clause by prefix (3.2 must not match 3.21)
- ✅ deriveSchemeRules › reads thresholds from the scheme's own clause text
- ✅ deriveSchemeRules › follows the document when the scheme changes its numbers
- ✅ deriveSchemeRules › falls back to defaults and says so when no scheme is given
- ✅ buildAuditReport › catches exactly the two demo traps with exact page/clause citations
- ✅ buildAuditReport › cites the evidence page for each applicant value
- ✅ buildAuditReport › is READY with no elicitation when every document is clean
- ✅ buildAuditReport › marks every citation UNVERIFIED when the scheme PDF is missing (non-matching scheme)
- ✅ buildAuditReport › handles a missing validity page as DATE_MISSING, not as valid
- ✅ buildAuditReport › flags a missing income certificate and over-limit income as CRITICAL
- ✅ buildAuditReport › turns unreadable files into warnings and keeps auditing the rest

### `tests/ts/correction.test.ts` (9)

- ✅ correction pack › refuses an empty confirmed name
- ✅ correction pack › refuses a name that no uploaded document contains
- ✅ correction pack › drafts a six-language plan and affidavit grounded in the cited clauses
- ✅ correction pack › writes no English words into the non-English action items
- ✅ correction pack › uses the page word of each language inside action items
- ✅ correction pack › exports Markdown in English plus the chosen language
- ✅ correction pack › omits the renewal checklist when the human unticks it
- ✅ correction pack › does not invent personal details: unknown fields stay blank
- ✅ correction pack › produces no affidavit when there is no name conflict

### `tests/ts/edge-cases.test.ts` (8)

- ✅ edge case: scanned blank PDF › is reported as unreadable and the rest of the bundle is still audited
- ✅ edge case: scanned blank PDF › a bundle of only a blank scan fails safe: nothing is guessed
- ✅ edge case: malformed date format › is flagged for a human, never treated as valid or expired
- ✅ edge case: non-matching scheme PDF › never cites another scheme's clause as support for our rules
- ✅ edge case: income boundary from real certificates › INR 2,50,000 passes and the clean bundle is READY
- ✅ edge case: income boundary from real certificates › INR 2,50,001 fails with the Clause 2.1 citation
- ✅ edge case: concurrent task IDs › runs 8 mixed audits at once with unique IDs and no cross-talk
- ✅ edge case: concurrent task IDs › parallel MCP submit_audit_bundle calls get distinct tasks

### `tests/ts/mcp-server.test.ts` (11)

- ✅ Pramaan MCP server › exposes the three tools and the three skills
- ✅ Pramaan MCP server › runs submit -> status -> report as a background task
- ✅ Pramaan MCP server › pauses for elicitation and drafts only after the human accepts
- ✅ Pramaan MCP server › drafts nothing when the human chooses decline
- ✅ Pramaan MCP server › drafts nothing when the human chooses cancel
- ✅ Pramaan MCP server › refuses to draft when the client cannot elicit
- ✅ Pramaan MCP server › rejects a confirmed name that is not in any document
- ✅ Pramaan MCP server › skips the gate entirely when there is no conflict
- ✅ Pramaan MCP server › refuses to draft before the audit finishes, and for unknown tasks
- ✅ Pramaan MCP server › requires at least one file
- ✅ Pramaan MCP server › accepts uploaded files as base64 and stores them under safe names

### `tests/ts/tasks.test.ts` (6)

- ✅ AuditTaskManager (async background tasks) › returns a queued task_id at once, then completes with a report
- ✅ AuditTaskManager (async background tasks) › keeps concurrent tasks separate
- ✅ AuditTaskManager (async background tasks) › records a parser crash as a failed task instead of throwing
- ✅ AuditTaskManager (async background tasks) › rejects an empty submission and unknown ids
- ✅ end to end with the real Python parser › audits the generated demo pack and finds both traps
- ✅ end to end with the real Python parser › reports a missing file as a parse error, not a crash

### `tests/ts/web/bridge.test.ts` (9)

- ✅ web bridge (Express over the MCP engine) › starts a demo audit and returns the cited report
- ✅ web bridge (Express over the MCP engine) › rejects a request with no files
- ✅ web bridge (Express over the MCP engine) › refuses to draft without an explicit human decision
- ✅ web bridge (Express over the MCP engine) › drafts after acceptance and keeps the renewal choice
- ✅ web bridge (Express over the MCP engine) › returns DECLINED and drafts nothing when the human declines
- ✅ web bridge (Express over the MCP engine) › rejects a name that is not in the evidence with 422
- ✅ web bridge (Express over the MCP engine) › 404s unknown tasks and unknown demo files (no path traversal)
- ✅ web bridge with the real parser › serves the demo PDF and audits uploads end to end
- ✅ web bridge with the real parser › keeps a clean bundle free of elicitation

### `tests/ts/web/trace.test.ts` (7)

- ✅ MCP trace (engine) › records submit, coalesces repeated status polls, then the gate and draft
- ✅ MCP trace (engine) › keeps traces separate between concurrent tasks
- ✅ MCP trace (bridge) and skills endpoint › shows the four MCP steps in order as the browser walks through the gate
- ✅ MCP trace (bridge) and skills endpoint › serves the three skills
- ✅ MCP trace (bridge) and skills endpoint › accepts any of the six languages for the plan export and ignores unknown ones
- ✅ task stage and citation targets › never shows the engine's English stage text in other languages
- ✅ task stage and citation targets › resolves a citation to the exact snippet, or to its document card

### `tests/ts/web/viewer.test.ts` (12)

- ✅ evidence cards › gives each document a status from the findings that use it
- ✅ evidence cards › flags only the outlier spelling, not the documents that agree
- ✅ evidence cards › shows the cited clauses on the scheme card, flagged ones marked
- ✅ evidence cards › adds an unreadable card for each parse error
- ✅ evidence cards › highlights the numbers a rule depends on
- ✅ affidavit .txt export › strips Markdown syntax but keeps every word
- ✅ i18n › has every UI string in all six languages, and no Hinglish
- ✅ i18n › leaves no English in non-English UI strings or findings
- ✅ i18n › localises the expiry trap with the engine's numbers, in all languages
- ✅ i18n › names both spellings in the name-drift explanation
- ✅ i18n › falls back to the engine's English message instead of inventing numbers
- ✅ i18n › formats rupees and dates for Indian readers
