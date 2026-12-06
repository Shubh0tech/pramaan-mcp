# Pramaan — Pre-publication Security & Privacy Audit

Generated 2026-12-06 18:25 UTC by `python scripts/audit_repo.py`.

**Result: CLEAN**

| Check | Scope | Result |
|---|---|---|
| API keys and tokens (Anthropic, OpenAI, Google, GitHub, AWS, Slack, private keys, hard-coded credentials) | 92 publishable files + git history | 0 found |
| Secret files (`.env*`, `*.pem`, `*.key`, `credentials.json`) | file names, incl. history | 0 found |
| Aadhaar numbers (12 digits passing the Verhoeff checksum) | text + PDF text layers | 0 found |
| PAN numbers | text + PDF text layers | 0 found |
| Email addresses (except @anthropic.com, GitHub noreply, example domains, .test) | text + PDF text layers | 0 found |
| Indian mobile numbers | text + PDF text layers | 0 found |

Git history: 4 commit(s) scanned.

All names in the demo pack are fictional (Aarav Sharma / Aarav S.), and every ID is marked DEMO.

## Binary files not text-scanned

- `docs/Pramaan_Demo.mp4`
- `docs/photos/pramaan_1.jpg`
- `docs/photos/pramaan_2.jpg`
- `docs/photos/pramaan_3.jpg`
- `docs/photos/pramaan_4.jpg`
- `docs/photos/pramaan_5.jpg`
- `docs/photos/pramaan_6.jpg`
- `docs/photos/pramaan_7.jpg`
- `docs/photos/pramaan_8.jpg`
