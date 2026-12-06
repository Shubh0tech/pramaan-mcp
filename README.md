# Pramaan

**Eligible Indian students lose scholarships over a middle initial or a certificate that expires 12 days too early. Pramaan catches those traps before the officer does, and shows its evidence for every one: file, page and clause.**

### Try it

| | |
|---|---|
| **Live demo, no login** | [**Open the live demo**](https://shubh0tech.github.io/pramaan-mcp/app/). Opens in your browser at once. Press *Load Demo Scholarship Bundle*. It replays the real engine's output for the demo bundle (uploading your own PDFs needs the full app). |
| **Full app (upload your own PDFs)** | [Open in GitHub Codespaces](https://codespaces.new/Shubh0tech/pramaan-mcp?quickstart=1). Needs a free GitHub account. |
| **Project page** | https://shubh0tech.github.io/pramaan-mcp/ |
| **Demo video** | [`docs/Pramaan_Demo.mp4`](docs/Pramaan_Demo.mp4), 2 minutes: load the bundle, catch both traps, click a citation to jump to the clause, pass the confirmation gate, copy or print the affidavit, switch between six languages. |
| **Your own always-on copy** | A `Dockerfile` and `render.yaml` are included. On Render, create a Blueprint from this repo. |

![Tests](https://img.shields.io/badge/tests-162%20passing-067647) ![MCP](https://img.shields.io/badge/MCP-Tasks%20·%20Elicitation%20·%20Skills%20·%20Uploads-C85A32) ![Data](https://img.shields.io/badge/demo%20data-100%25%20synthetic-111318)

Pramaan (प्रमाण, "evidence") is an evidence-first scholarship and welfare eligibility auditor, built as an **MCP server** plus a browser viewer. It reads a student's PDFs, runs every rule as deterministic code, cites the exact clause it applied, and **stops to ask the student** before it drafts any affidavit, in English, Hindi, Tamil, Telugu, Bengali or Marathi.

---

## What it catches (demo bundle)

| | Finding | Evidence | Rule |
|---|---|---|---|
| 🔴 | Income certificate valid until **22 Dec 2026**: only 12 days after the 10 Dec cutoff, the rule needs 30 | `02_income_certificate.pdf`, Page 2 | `01_scheme_rules_nsp.pdf`, Page 2, **Clause 3.2** |
| 🔴 | Name **"Aarav S."** on the income certificate vs **"Aarav Sharma"** on the marksheet | `02_income_certificate.pdf`, Page 1 | `01_scheme_rules_nsp.pdf`, Page 3, **Clause 4.1** |
| 🟢 | Income ₹2,10,000 is within the ₹2,50,000 limit | `02_income_certificate.pdf`, Page 1 | Clause 2.1 |
| 🟢 | CGPA 8.4 ≥ 6.0; domicile certificate valid to 2030 | marksheet p2, domicile p2 | Clauses 5.1, 3.2 |

Then it pauses at the **Human-in-the-Loop gate**. The student confirms "Aarav Sharma" and ticks *Include renewal steps*, and only then does Pramaan produce a multilingual action checklist and a downloadable correction-affidavit draft.

---

## Architecture

```mermaid
flowchart LR
    subgraph Clients
        CD["Claude Desktop<br/>(MCP client)"]
        WEB["Web viewer<br/>Vite + React + Tailwind"]
    end

    subgraph Server["mcp-server (TypeScript)"]
        MCP["index.ts<br/>MCP tools + skill resources"]
        TASKS["tasks.ts<br/>async background audit tasks"]
        AUD["auditor.ts<br/>deterministic checks<br/>income · expiry · name · merit"]
        CORR["correction.ts<br/>multilingual plan + affidavit draft"]
        SK[("skills/*/SKILL.md<br/>scholarship-audit<br/>cross-doc-check<br/>multilingual-explainer")]
    end

    PARSER["parser.py<br/>PyMuPDF: per-page text,<br/>fields, verbatim clauses"]
    PDFS[("Uploaded PDFs<br/>or demo-pack")]
    BRIDGE["web-app/server/bridge.ts<br/>Express"]

    CD -- "submit_audit_bundle<br/>get_audit_status<br/>draft_correction_pack" --> MCP
    CD -. "reads skill:// resources" .-> SK
    WEB -- "/api" --> BRIDGE
    BRIDGE --> TASKS
    MCP --> TASKS
    PDFS --> PARSER
    TASKS -- "spawn (no shell)" --> PARSER
    PARSER -- "JSON per page" --> TASKS
    TASKS --> AUD
    AUD -- "AuditReport<br/>CRITICAL/WARNING/PASS<br/>+ citations" --> MCP
    MCP -- "Elicitation:<br/>confirmed_legal_name,<br/>include_renewal_checklist" --> CD
    MCP --> CORR
    BRIDGE -- "explicit accept only" --> CORR
```

The browser bridge and the MCP server call **the same engine**. Neither contains audit logic of its own, and the UI only formats numbers the engine already computed.

### The 4 MCP primitives (Nov 2026) it uses

| Primitive | Where | How Pramaan uses it |
|---|---|---|
| **File Uploads** | `submit_audit_bundle` (`files: [{filename, content_base64}]`) | PDFs are uploaded straight into the tool call, saved under sanitised names in a private temp folder, and parsed. Local `file_paths` work too. |
| **Async / Background Tasks** | `submit_audit_bundle` → `get_audit_status` | The audit runs in the background and returns a `task_id` at once. Clients poll progress (`queued → running → completed`) and the structured report. Implemented as a task manager inside the server, so it works on any MCP client, and tested with concurrent submissions. |
| **Elicitation** | `draft_correction_pack` | Before drafting anything, the server calls `elicitInput` with a form schema (`confirmed_legal_name`, `include_renewal_checklist`). Decline or cancel → nothing is drafted. A client without elicitation support → refused with `ELICITATION_REQUIRED`. |
| **Skills over MCP** | `skill://pramaan/<name>/SKILL.md` resources | Three domain playbooks ship *with the server*: how to run an audit, how to explain cross-document conflicts, and how to explain results in six Indian languages without changing a number. |

---

## Quickstart

Prerequisites: Node 20+, Python 3.10+, and `pip install -r requirements.txt` (PyMuPDF, reportlab, pytest).

```bash
npm install                              # also builds the MCP server
python demo-pack/generate_demo_pdfs.py   # writes the 4 synthetic PDFs
npm run dev                              # web viewer on http://localhost:5173
```

Click **Load Demo Scholarship Bundle**, then pick a language from the globe menu (English, हिन्दी, தமிழ், తెలుగు, বাংলা, मराठी). Click any citation badge on the right to jump to that clause in the source document.

### Use it from Claude Desktop

Add this to `claude_desktop_config.json` (Windows: `%APPDATA%\Claude\`, macOS: `~/Library/Application Support/Claude/`), with your absolute path:

```json
{
  "mcpServers": {
    "pramaan": {
      "command": "node",
      "args": ["/absolute/path/to/pramaan-mcp/mcp-server/dist/index.js"],
      "env": { "PRAMAAN_PYTHON": "python" }
    }
  }
}
```

Restart Claude Desktop and ask: *"Audit the Pramaan demo bundle and explain the problems in Hindi."* Claude will call `submit_audit_bundle` with `use_demo_bundle: true`, poll `get_audit_status`, and call `draft_correction_pack` only after asking you to confirm your name.

---

## Failure modes & guardrails

Every row below is covered by an automated test that runs real PDFs through the real parser (`tests/ts/edge-cases.test.ts`, `tests/py/test_edge_cases.py`).

| Edge case we tested | What could go wrong | What Pramaan does |
|---|---|---|
| **Scanned blank PDF** (image-only, no text layer) | Silently treated as "no problems found" | Typed `EMPTY_PDF` error → `UNREADABLE_EMPTY_PDF` warning. The file is excluded and the rest of the bundle is still audited. A bundle of *only* blank scans fails safe: `REJECTION_RISK`, every citation `UNVERIFIED`, nothing guessed. |
| **Malformed date** (`Valid Until: 31/31/2026`) | Parsed as some other date, or the certificate treated as valid | Strict date parsing (accepts `YYYY-MM-DD`, `DD-MM-YYYY`, `DD/MM/YYYY` only, and rejects impossible dates). Raises `DATE_MALFORMED` for a human to check; it is never treated as valid or expired. The raw text is kept as evidence. |
| **Non-matching scheme PDF** (another scheme's rules with the same clause numbers) | **Hallucinated citation**: quoting the other scheme's "Clause 2.1" as the source of the ₹2,50,000 limit | A clause is cited only if its own text states the rule. Otherwise the citation is `UNVERIFIED` and `SCHEME_RULES_NOT_MATCHED` warns that the defaults were used. *This was a real bug that the QA pass found and fixed; a regression test now guards it.* |
| **Concurrent tasks** (8 real audits at once + 3 parallel MCP calls) | Results swapped between students | Each task gets a UUID and its own state. Every result is checked against its own input files and expected verdict. |
| Income at the boundary (₹2,50,000 vs ₹2,50,001, Indian digit grouping) | Off-by-one on "must not exceed" | Inclusive limit: ₹2,50,000 passes and ₹2,50,001 fails, each with a Clause 2.1 citation. |
| Confirmed name not in any document | Affidavit for a name no document supports | Rejected with `NAME_NOT_IN_EVIDENCE`. The human chooses *between* evidence; they cannot type in a new name. |
| Human declines, or the client can't elicit | Affidavit drafted anyway | Nothing is drafted (`DECLINED` / `CANCELLED` / `ELICITATION_REQUIRED`). |

### Engineering rules (from [CLAUDE.md](CLAUDE.md))

1. **Zero hallucinated citations.** Every finding cites `filename`, `page_number` and a verbatim `clause_id`, or says `UNVERIFIED`.
2. **Deterministic math first.** Income slabs, expiry buffers against `2026-12-10` and name diffs are pure TypeScript functions. Thresholds are read from the scheme PDF itself.
3. **Mandatory elicitation gate.** No affidavit or appeal is drafted without human confirmation.
4. **Strict privacy.** The demo data is 100% fictional. `npm run audit` scans every publishable file, PDF text layer and the git history for API keys, `.env` files, Aadhaar/PAN numbers, emails and phone numbers (latest result: [docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md)).

---

## Tests

```bash
npm test             # regenerate demo PDFs, then Pytest + type checks + Vitest
npm run test:report  # same, plus the production build, written to docs/TEST_RESULTS.md
npm run audit        # secrets & personal-data scan, written to docs/SECURITY_AUDIT.md
```

**162 tests** (64 Pytest + 98 Vitest), all passing. The full list is in [docs/TEST_RESULTS.md](docs/TEST_RESULTS.md). They cover the parser and its typed errors, every auditor boundary, the MCP protocol end to end over an in-memory transport (including all elicitation outcomes), the background tasks, the web bridge, the viewer's translations, and the privacy scanner.

---

## Repository layout

```
pramaan-mcp/
├── CLAUDE.md                     engineering & safety rules
├── demo-pack/                    generate_demo_pdfs.py + 4 synthetic PDFs
├── mcp-server/
│   ├── src/index.ts              MCP server: tools, skill resources, elicitation
│   ├── src/tasks.ts              background task manager + Python bridge
│   ├── src/auditor.ts            deterministic checks + AuditReport
│   ├── src/correction.ts         multilingual action plan + affidavit draft
│   ├── src/uploads.ts            safe upload handling
│   ├── src/parser.py             PyMuPDF extractor with typed errors
│   └── skills/                   scholarship-audit · cross-doc-check · multilingual-explainer
├── web-app/                      Vite + React + Tailwind viewer, server/bridge.ts (Express)
├── tests/                        py/ (Pytest) · ts/ (Vitest) · fixtures/make_edge_pdfs.py
├── scripts/                      test-report.mjs · audit_repo.py
└── docs/                         TEST_RESULTS.md · SECURITY_AUDIT.md
```

## Limits (honest ones)

- The parser reads labelled fields (`Name of Applicant:`, `Valid Until:` …) from PDFs that have a text layer. Image-only scans are refused rather than OCR'd.
- Scheme rules are matched by clause number *and* content. A scheme that words its rules very differently will show `UNVERIFIED` until it is supported.
- The affidavit is a **draft** with blanks for details the documents don't contain. It is not legal advice and has to be checked, signed and notarised.

---

Built by Shubhanshu on the Model Context Protocol. All names, IDs and documents in this repository are fictional.
