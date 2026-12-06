# CLAUDE.md — Pramaan Engineering & Safety Rules

Pramaan is an **Evidence-First Scholarship & Welfare Eligibility Auditor** for Indian
students. It cross-verifies a student's documents against a scheme's rules and returns a
fix plan in English, Hindi, Tamil, Telugu, Bengali and Marathi, with exact page and clause
citations.

It is a **deterministic, verifiable, human-in-the-loop MCP system**, not a generic chatbot
wrapper. It uses four MCP capabilities: **File Uploads**, **Skills over MCP**,
**Async (background) Tasks**, and **Elicitation**.

## Pipeline

```
uploaded PDFs ──► parser.py (PyMuPDF: per-page text + fields + clauses)
              ──► auditor.ts (deterministic: income slab, expiry buffer, name match, clause citation)
              ──► AuditReport (CRITICAL / WARNING / PASS + exact citations + requires_elicitation)
              ──► Elicitation gate (human confirms legal name + renewal checklist)
              ──► multilingual (en · hi · ta · te · bn · mr) action plan + correction affidavit DRAFT
```

## Repository structure

```
pramaan-mcp/
├── CLAUDE.md                      # Engineering & safety rules (this file)
├── README.md                      # Visual README + GIF + Failure Modes
├── demo-pack/                     # 100% synthetic PDFs (no real data)
│   ├── generate_demo_pdfs.py      # Generates 4 realistic test PDFs
│   ├── 01_scheme_rules_nsp.pdf    # Scholarship rules (clauses + pages)
│   ├── 02_income_certificate.pdf  # Trap: expires in 12d + name drift
│   ├── 03_marksheet_iitm.pdf      # Canonical name + CGPA 8.4
│   └── 04_domicile_cert.pdf       # Valid domicile certificate
├── mcp-server/
│   ├── package.json               # TS + @modelcontextprotocol/sdk
│   ├── src/index.ts               # MCP server (Tasks + Elicitation)
│   ├── src/auditor.ts             # Deterministic date/slab/name checks
│   ├── src/parser.py              # PyMuPDF text + page extractor
│   └── skills/
│       ├── scholarship-audit/SKILL.md
│       ├── cross-doc-check/SKILL.md
│       └── multilingual-explainer/SKILL.md
├── web-app/                       # Vite + React + Tailwind viewer
└── tests/                         # 40+ Vitest + Pytest tests
```

## Non-negotiable engineering guardrails

1. **Zero hallucinated citations.** Every mismatch or eligibility rule MUST cite an exact
   `filename`, `page_number`, and verbatim `clause_id` extracted from the PDF. If any of
   these is missing, the citation is `UNVERIFIED`. Never invent a clause, page or value.
2. **Deterministic math first.** Income thresholds, certificate expiry dates (compared
   against the cutoff `2026-12-10`), and name-spelling diffs MUST run in deterministic
   TypeScript/Python functions before any LLM explanation. The LLM only explains results
   that the code has already computed.
3. **Mandatory elicitation gate.** Never auto-generate an official correction affidavit or
   appeal letter when a name or date conflict is found. Pause via MCP Elicitation to collect
   human confirmation (`confirmed_legal_name`, `include_renewal_checklist`) first. If the
   client cannot elicit, or the human declines or cancels, produce no draft.
4. **Strict privacy.** All demo files use 100% fictional names (e.g. Aarav Sharma /
   Aarav S.) and fake IDs. Never commit real Aadhaar, PAN or student records, API keys, or
   `.env` secrets.

## Commands

From the repo root:

| Task | Command |
|---|---|
| Install JS deps | `npm install` |
| Install Python deps | `pip install -r requirements.txt` |
| Generate demo PDFs | `python demo-pack/generate_demo_pdfs.py` |
| Build MCP server | `npm run build` |
| Run all tests | `npm test` (Pytest + Vitest) |
| Python tests only | `npm run test:py` |
| TS tests only | `npm run test:ts` |
| Start MCP server (stdio) | `npm start` |
| Web viewer (dev: bridge :8787 + Vite :5173) | `npm run dev` |
| Web viewer (production build, served by bridge) | `npm run build && npm run start:web` |

The server calls Python through `PRAMAAN_PYTHON` (default `python`).

The web viewer (`web-app/`) never re-implements audit logic: `server/bridge.ts` calls the same
engine as the MCP server, and the UI only formats values the engine computed. Its
Human-in-the-Loop card is the browser's equivalent of the MCP Elicitation gate, and the bridge
refuses to draft without an explicit `decision: "accept"`.

## Working rules

- Keep auditor functions pure: no I/O, no clock reads. Dates are passed in.
- Any new check needs tests for the pass path, the fail path, and the boundary.
- Run `npm test` and fix every failure before reporting a task done.
