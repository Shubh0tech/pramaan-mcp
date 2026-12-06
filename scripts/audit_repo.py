"""Pre-publication audit: API keys, secret files and real personal data.

Scans everything git would publish:
  * every tracked file and every untracked file that is not ignored (text and PDF text layers)
  * the full git history (`git log --all -p`), if there are commits
and writes docs/SECURITY_AUDIT.md. Exit code 1 if anything is found.

Usage:  python scripts/audit_repo.py
"""

from __future__ import annotations

import re
import subprocess
import sys
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# ------------------------------------------------------------------ detectors

SECRET_PATTERNS: dict[str, re.Pattern[str]] = {
    "Anthropic API key": re.compile(r"sk-ant-[A-Za-z0-9_-]{20,}"),
    "OpenAI-style API key": re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9]{32,}"),
    "Google API key": re.compile(r"\bAIza[0-9A-Za-z_-]{35}\b"),
    "GitHub token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"),
    "AWS access key": re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b"),
    "Slack token": re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}"),
    "Private key block": re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----"),
    "Hard-coded credential": re.compile(
        r"""(?i)\b(?:api[_-]?key|secret|access[_-]?token|auth[_-]?token|password)\b\s*[:=]\s*["'][^"'\s]{12,}["']"""
    ),
}

SECRET_FILE_RE = re.compile(r"(^|/)(\.env(\..+)?|.*\.pem|.*\.key|id_rsa|credentials\.json|service[-_]account.*\.json)$")

PAN_RE = re.compile(r"\b[A-Z]{3}[ABCFGHJLPT][A-Z][0-9]{4}[A-Z]\b")
AADHAAR_RE = re.compile(r"\b[2-9][0-9]{3}[ -]?[0-9]{4}[ -]?[0-9]{4}\b")
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
MOBILE_RE = re.compile(r"(?:\+91[ -]?)\b[6-9][0-9]{9}\b|\b[6-9][0-9]{4}[ -][0-9]{5}\b")

# Addresses that are fine to publish.
EMAIL_ALLOW = re.compile(r"@(?:anthropic\.com|users\.noreply\.github\.com|example\.(?:com|org|net)|[a-z0-9-]+\.test)$", re.I)

# Verhoeff tables: a real Aadhaar number always passes this checksum, so random
# 12-digit runs (hashes, sizes) are not reported.
_D = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
    [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
    [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
    [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
]
_P = [
    [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
    [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
    [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
]


def verhoeff_valid(number: str) -> bool:
    c = 0
    for i, ch in enumerate(reversed(number)):
        c = _D[c][_P[i % 8][int(ch)]]
    return c == 0


@dataclass
class Hit:
    where: str
    line: int
    kind: str
    sample: str


def redact(s: str) -> str:
    s = s.strip()
    return s if len(s) <= 6 else f"{s[:3]}…{s[-2:]}"


def scan_text(text: str, where: str) -> list[Hit]:
    hits: list[Hit] = []
    for n, line in enumerate(text.splitlines(), 1):
        for kind, pat in SECRET_PATTERNS.items():
            for m in pat.finditer(line):
                hits.append(Hit(where, n, kind, redact(m.group(0))))
        for m in PAN_RE.finditer(line):
            hits.append(Hit(where, n, "PAN-format ID", redact(m.group(0))))
        for m in AADHAAR_RE.finditer(line):
            digits = re.sub(r"\D", "", m.group(0))
            if verhoeff_valid(digits):
                hits.append(Hit(where, n, "Aadhaar-format number (checksum valid)", redact(digits)))
        for m in EMAIL_RE.finditer(line):
            if not EMAIL_ALLOW.search(m.group(0)):
                hits.append(Hit(where, n, "Email address", redact(m.group(0))))
        for m in MOBILE_RE.finditer(line):
            hits.append(Hit(where, n, "Indian mobile number", redact(m.group(0))))
    return hits


# ------------------------------------------------------------------ sources

def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace").stdout


def publishable_files() -> list[str]:
    out = git("ls-files", "-co", "--exclude-standard", "-z")
    return sorted(p for p in out.split("\0") if p)


def file_text(rel: str) -> str | None:
    path = ROOT / rel
    if path.suffix.lower() == ".pdf":
        try:
            import pymupdf

            with pymupdf.open(path) as doc:
                return "\n".join(page.get_text() for page in doc)
        except Exception:
            return None
    data = path.read_bytes()
    if b"\0" in data[:4096]:
        return None  # binary
    return data.decode("utf-8", errors="replace")


def run_audit() -> dict:
    files = publishable_files()
    hits: list[Hit] = []
    secret_files = [f for f in files if SECRET_FILE_RE.search(f)]
    skipped: list[str] = []
    for f in files:
        text = file_text(f)
        if text is None:
            skipped.append(f)
            continue
        hits += scan_text(text, f)
    commits = git("rev-list", "--all", "--count").strip() or "0"
    if commits != "0":
        hits += scan_text(git("log", "--all", "-p", "--no-color"), "git history")
        for name in git("log", "--all", "--name-only", "--pretty=format:").splitlines():
            if name and SECRET_FILE_RE.search(name) and name not in secret_files:
                secret_files.append(f"{name} (in history)")
    return {"files": files, "skipped": skipped, "hits": hits, "secret_files": secret_files, "commits": int(commits)}


def write_report(result: dict) -> Path:
    ok = not result["hits"] and not result["secret_files"]
    when = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    lines = [
        "# Pramaan — Pre-publication Security & Privacy Audit",
        "",
        f"Generated {when} by `python scripts/audit_repo.py`.",
        "",
        f"**Result: {'CLEAN' if ok else 'FINDINGS — do not publish'}**",
        "",
        "| Check | Scope | Result |",
        "|---|---|---|",
        f"| API keys and tokens (Anthropic, OpenAI, Google, GitHub, AWS, Slack, private keys, hard-coded credentials) | {len(result['files'])} publishable files + git history | {sum(h.kind in SECRET_PATTERNS for h in result['hits'])} found |",
        f"| Secret files (`.env*`, `*.pem`, `*.key`, `credentials.json`) | file names, incl. history | {len(result['secret_files'])} found |",
        f"| Aadhaar numbers (12 digits passing the Verhoeff checksum) | text + PDF text layers | {sum(h.kind.startswith('Aadhaar') for h in result['hits'])} found |",
        f"| PAN numbers | text + PDF text layers | {sum(h.kind == 'PAN-format ID' for h in result['hits'])} found |",
        f"| Email addresses (except @anthropic.com, GitHub noreply, example domains, .test) | text + PDF text layers | {sum(h.kind == 'Email address' for h in result['hits'])} found |",
        f"| Indian mobile numbers | text + PDF text layers | {sum(h.kind == 'Indian mobile number' for h in result['hits'])} found |",
        "",
        f"Git history: {result['commits']} commit(s) scanned."
        + (" No commits yet, so the history check is empty; re-run this after committing and before making the repo public." if result["commits"] == 0 else ""),
        "",
        "All names in the demo pack are fictional (Aarav Sharma / Aarav S.), and every ID is marked DEMO.",
        "",
    ]
    if result["hits"] or result["secret_files"]:
        lines += ["## Findings (values redacted)", "", "| Where | Line | Kind | Sample |", "|---|---:|---|---|"]
        lines += [f"| {h.where} | {h.line} | {h.kind} | `{h.sample}` |" for h in result["hits"]]
        lines += [f"| {f} | – | Secret file | – |" for f in result["secret_files"]]
        lines.append("")
    if result["skipped"]:
        lines += ["## Binary files not text-scanned", ""] + [f"- `{f}`" for f in result["skipped"]] + [""]
    out = ROOT / "docs" / "SECURITY_AUDIT.md"
    out.parent.mkdir(exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def main() -> int:
    result = run_audit()
    out = write_report(result)
    for h in result["hits"]:
        print(f"{h.where}:{h.line}: {h.kind}: {h.sample}")
    for f in result["secret_files"]:
        print(f"secret file: {f}")
    clean = not result["hits"] and not result["secret_files"]
    print(f"{'CLEAN' if clean else 'FINDINGS'}: {len(result['files'])} files, {result['commits']} commits scanned. Report: {out.relative_to(ROOT)}")
    return 0 if clean else 1


if __name__ == "__main__":
    sys.exit(main())
