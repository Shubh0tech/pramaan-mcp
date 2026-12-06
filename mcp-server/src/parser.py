"""Pramaan PDF extractor (PyMuPDF).

Turns each PDF into structured JSON, one entry per page:

    {filename, page_count, doc_type, pages: [
        {filename, page_number, raw_text,
         extracted_fields: {name, income_inr, expiry_date, expiry_date_raw, cgpa, state,
                            clauses: [{clause_id, text}]}}]}

Extraction is deterministic regex work over the PDF text layer. Nothing is guessed: a field
that is not found is null. Bad inputs raise typed ParserError subclasses.

CLI:  python parser.py FILE [FILE ...]
      prints {"documents": [...], "errors": [...]} as JSON on stdout; exit code 0 even when
      some files fail (per-file errors are reported in "errors"), 2 on bad usage.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import date
from pathlib import Path
from typing import Any

try:  # PyMuPDF >= 1.24 prefers `pymupdf`; older installs only expose `fitz`.
    import pymupdf as fitz
except ImportError:  # pragma: no cover
    import fitz  # type: ignore[no-redef]


# ---------------------------------------------------------------- typed errors

class ParserError(Exception):
    """Base class. `code` is stable and machine-readable."""

    code = "PARSER_ERROR"

    def __init__(self, filename: str, message: str):
        super().__init__(message)
        self.filename = filename
        self.message = message

    def to_dict(self) -> dict[str, str]:
        return {"type": self.code, "filename": self.filename, "message": self.message}


class PdfNotFoundError(ParserError):
    code = "PDF_NOT_FOUND"


class NotAPdfError(ParserError):
    code = "NOT_A_PDF"


class CorruptPdfError(ParserError):
    code = "CORRUPT_PDF"


class EmptyPdfError(ParserError):
    """Zero pages, or no text layer at all (e.g. a blank scan)."""

    code = "EMPTY_PDF"


# ---------------------------------------------------------------- field patterns

NAME_RE = re.compile(
    r"^(?:Name of (?:the )?Applicant|Applicant Name|Student Name|Name of Student|Name)\s*:\s*(.+?)\s*$",
    re.IGNORECASE | re.MULTILINE,
)
INCOME_RE = re.compile(
    r"^Annual (?:Family )?Income\s*:\s*(?:INR|Rs\.?|₹)?\s*([\d,]+)(?:\.\d+)?\s*(?:/-)?\s*$",
    re.IGNORECASE | re.MULTILINE,
)
EXPIRY_RE = re.compile(
    r"^Valid (?:Until|Upto|Up to|Till)\s*:\s*(.+?)\s*$", re.IGNORECASE | re.MULTILINE
)
CGPA_RE = re.compile(r"^CGPA\s*:\s*(\d+(?:\.\d+)?)\s*$", re.IGNORECASE | re.MULTILINE)
STATE_RE = re.compile(r"^State\s*:\s*(.+?)\s*$", re.IGNORECASE | re.MULTILINE)
CLAUSE_START_RE = re.compile(r"^Clause\s+(\d+(?:\.\d+)*)\s+(.*)$")
BOILERPLATE_RE = re.compile(r"^(?:Page \d+ of \d+|SYNTHETIC DEMO DOCUMENT\b.*)$")

DOC_TYPE_RULES: list[tuple[str, re.Pattern[str]]] = [
    ("scheme_rules", re.compile(r"\bScheme\b.*\bRules\b|\bClause\s+\d+\.\d+", re.IGNORECASE)),
    ("income_certificate", re.compile(r"\bIncome Certificate\b", re.IGNORECASE)),
    ("domicile_certificate", re.compile(r"\bDomicile Certificate\b", re.IGNORECASE)),
    ("marksheet", re.compile(r"\b(?:Grade Statement|Marksheet|Mark Sheet|CGPA)\b", re.IGNORECASE)),
]


def parse_indian_amount(raw: str) -> int | None:
    """'2,10,000' or '210,000' or '210000' -> 210000. Anything else -> None."""
    digits = raw.replace(",", "").strip()
    return int(digits) if digits.isdigit() else None


def normalize_date(raw: str) -> str | None:
    """Accept YYYY-MM-DD, DD-MM-YYYY or DD/MM/YYYY (Indian order). Return ISO or None."""
    s = raw.strip()
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        y, mo, d = (int(x) for x in m.groups())
    else:
        m = re.fullmatch(r"(\d{2})[/-](\d{2})[/-](\d{4})", s)
        if not m:
            return None
        d, mo, y = (int(x) for x in m.groups())
    try:
        return date(y, mo, d).isoformat()
    except ValueError:
        return None


def extract_clauses(text: str) -> list[dict[str, str]]:
    """Collect 'Clause X.Y ...' paragraphs. Wrapped lines are joined with single spaces."""
    clauses: list[dict[str, str]] = []
    current: dict[str, Any] | None = None
    for line in text.splitlines():
        line = line.strip()
        m = CLAUSE_START_RE.match(line)
        if m:
            if current:
                clauses.append(current)
            current = {"clause_id": m.group(1), "parts": [m.group(2)]}
        elif current is not None:
            if not line or BOILERPLATE_RE.match(line):
                clauses.append(current)
                current = None
            else:
                current["parts"].append(line)
    if current:
        clauses.append(current)
    return [
        {"clause_id": c["clause_id"], "text": " ".join(p for p in c["parts"] if p).strip()}
        for c in clauses
    ]


def extract_fields(text: str) -> dict[str, Any]:
    name = NAME_RE.search(text)
    income = INCOME_RE.search(text)
    expiry = EXPIRY_RE.search(text)
    cgpa = CGPA_RE.search(text)
    state = STATE_RE.search(text)
    expiry_raw = expiry.group(1) if expiry else None
    return {
        "name": name.group(1) if name else None,
        "income_inr": parse_indian_amount(income.group(1)) if income else None,
        "expiry_date": normalize_date(expiry_raw) if expiry_raw else None,
        "expiry_date_raw": expiry_raw,
        "cgpa": float(cgpa.group(1)) if cgpa else None,
        "state": state.group(1) if state else None,
        "clauses": extract_clauses(text),
    }


def classify(full_text: str) -> str:
    # Use the first page's title line first: it is the most reliable signal.
    for doc_type, pattern in DOC_TYPE_RULES:
        if pattern.search(full_text.splitlines()[0] if full_text.strip() else ""):
            return doc_type
    for doc_type, pattern in DOC_TYPE_RULES:
        if pattern.search(full_text):
            return doc_type
    return "unknown"


# ---------------------------------------------------------------- public API

def parse_pdf(path: str | Path) -> dict[str, Any]:
    p = Path(path)
    filename = p.name
    if not p.exists() or not p.is_file():
        raise PdfNotFoundError(filename, f"File not found: {p}")
    with p.open("rb") as fh:
        head = fh.read(1024)
    if not head:
        raise EmptyPdfError(filename, "File is 0 bytes")
    if b"%PDF-" not in head:
        raise NotAPdfError(filename, "Missing %PDF- header; not a PDF file")
    try:
        doc = fitz.open(str(p))
    except Exception as exc:  # PyMuPDF raises several types for broken files
        raise CorruptPdfError(filename, f"Cannot open PDF: {exc}") from exc
    try:
        if doc.page_count == 0:
            raise EmptyPdfError(filename, "PDF has 0 pages")
        pages = []
        try:
            for page in doc:
                raw = page.get_text("text")
                pages.append({
                    "filename": filename,
                    "page_number": page.number + 1,
                    "raw_text": raw,
                    "extracted_fields": extract_fields(raw),
                })
        except Exception as exc:
            raise CorruptPdfError(filename, f"Cannot read page text: {exc}") from exc
    finally:
        doc.close()
    full_text = "\n".join(pg["raw_text"] for pg in pages)
    if not full_text.strip():
        raise EmptyPdfError(filename, "PDF has no extractable text (blank or scanned image)")
    return {
        "filename": filename,
        "page_count": len(pages),
        "doc_type": classify(full_text),
        "pages": pages,
    }


def parse_bundle(paths: list[str]) -> dict[str, Any]:
    documents, errors = [], []
    for path in paths:
        try:
            documents.append(parse_pdf(path))
        except ParserError as err:
            errors.append(err.to_dict())
    return {"documents": documents, "errors": errors}


def main(argv: list[str]) -> int:
    if not argv:
        print(json.dumps({"error": "usage: parser.py FILE [FILE ...]"}), file=sys.stderr)
        return 2
    sys.stdout.reconfigure(encoding="utf-8")
    print(json.dumps(parse_bundle(argv), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
