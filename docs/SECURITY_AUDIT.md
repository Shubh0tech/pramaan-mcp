# Pramaan — Pre-publication Security & Privacy Audit

Generated 2026-12-06 08:02 UTC by `python scripts/audit_repo.py`.

**Result: CLEAN**

| Check | Scope | Result |
|---|---|---|
| API keys and tokens (Anthropic, OpenAI, Google, GitHub, AWS, Slack, private keys, hard-coded credentials) | 63 publishable files + git history | 0 found |
| Secret files (`.env*`, `*.pem`, `*.key`, `credentials.json`) | file names, incl. history | 0 found |
| Aadhaar numbers (12 digits passing the Verhoeff checksum) | text + PDF text layers | 0 found |
| PAN numbers | text + PDF text layers | 0 found |
| Email addresses (except @anthropic.com, example domains, .test) | text + PDF text layers | 0 found |
| Indian mobile numbers | text + PDF text layers | 0 found |

Git history: 0 commit(s) scanned. No commits yet, so the history check is empty; re-run this after committing and before making the repo public.

All names in the demo pack are fictional (Aarav Sharma / Aarav S.), and every ID is marked DEMO.
