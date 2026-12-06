"""Edge-case PDFs for the QA stress tests. All data is FICTIONAL.

Usage:  python tests/fixtures/make_edge_pdfs.py OUTPUT_DIR
"""

from __future__ import annotations

import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "demo-pack"))
from generate_demo_pdfs import Doc  # noqa: E402


def blank_scan(path: Path) -> None:
    """Two pages with no text layer at all, like an image-only scan of a blank sheet."""
    c = canvas.Canvas(str(path), pagesize=A4, invariant=1)
    c.setFillGray(0.96)
    c.rect(0, 0, *A4, fill=1, stroke=0)
    c.showPage()
    c.rect(0, 0, *A4, fill=1, stroke=0)
    c.save()


def income_cert(path: Path, *, name: str, income: str, valid_until: str) -> None:
    d = Doc(path, "Income Certificate (Demo) - Office of the Tehsildar, Demo Tehsil", 2)
    d.new_page("Certificate Details")
    d.kv("Certificate No", "INC-DEMO-EDGE-0001")
    d.kv("Name of Applicant", name)
    d.kv("Annual Family Income", income)
    d.new_page("Validity and Authority")
    d.kv("Valid Until", valid_until)
    d.kv("Issuing Authority", "Tehsildar, Demo Tehsil (fictional office)")
    d.save()


def other_scheme(path: Path) -> None:
    """A real-looking rules PDF for a DIFFERENT scheme: same clause numbers, unrelated rules."""
    d = Doc(path, "State Sports Merit Scheme (Demo) - Rules 2026", 2)
    d.new_page("Section 1: Participation")
    d.para("Clause 1.1 The applicant must have represented the district in a recognised sport.")
    d.para("Clause 2.1 Attendance at the annual sports camp is compulsory for all applicants.")
    d.new_page("Section 2: Selection")
    d.para("Clause 3.2 Selection trials are held at the district stadium in the first week of March.")
    d.para("Clause 7.1 The decision of the selection committee is final.")
    d.save()


GENERATORS = {
    "edge_blank_scan.pdf": blank_scan,
    "edge_income_malformed_date.pdf": lambda p: income_cert(p, name="Aarav Sharma", income="INR 2,10,000", valid_until="31/31/2026"),
    "edge_income_exact_limit.pdf": lambda p: income_cert(p, name="Aarav Sharma", income="INR 2,50,000", valid_until="2027-01-09"),
    "edge_income_one_over.pdf": lambda p: income_cert(p, name="Aarav Sharma", income="INR 2,50,001", valid_until="2027-06-30"),
    "edge_other_scheme_rules.pdf": other_scheme,
}


def generate(out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, fn in GENERATORS.items():
        p = out_dir / name
        fn(p)
        paths.append(p)
    return paths


if __name__ == "__main__":
    for p in generate(Path(sys.argv[1])):
        print(f"wrote {p}")
