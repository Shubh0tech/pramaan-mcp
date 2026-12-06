"""Generate the 4 synthetic Pramaan demo PDFs.

Every name, ID, number and authority here is FICTIONAL. Nothing in this file refers to a
real person or a real certificate. Output is reproducible (reportlab invariant mode).

Usage:  python demo-pack/generate_demo_pdfs.py [output_dir]
"""

from __future__ import annotations

import sys
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas

HERE = Path(__file__).resolve().parent
PAGE_W, PAGE_H = A4
MARGIN = 20 * mm
LINE = 6 * mm
BODY_FONT = ("Helvetica", 11)
WRAP = 88  # characters per line

SYNTHETIC_NOTE = "SYNTHETIC DEMO DOCUMENT - fictional data, not a real record."


def _wrap(text: str, width: int = WRAP) -> list[str]:
    words, lines, cur = text.split(), [], ""
    for w in words:
        if cur and len(cur) + 1 + len(w) > width:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    if cur:
        lines.append(cur)
    return lines


class Doc:
    """Tiny page writer: title, paragraphs, key/value lines, footers with page numbers."""

    def __init__(self, path: Path, title: str, total_pages: int):
        self.c = canvas.Canvas(str(path), pagesize=A4, invariant=1)
        self.c.setTitle(title)
        self.c.setAuthor("Pramaan demo-pack (synthetic)")
        self.title = title
        self.total = total_pages
        self.page = 0
        self.y = 0.0

    def new_page(self, heading: str | None = None) -> None:
        if self.page:
            self.c.showPage()
        self.page += 1
        self.y = PAGE_H - MARGIN
        self.c.setFillColorRGB(0, 0, 0)
        self.c.setFont("Helvetica-Bold", 14)
        self.c.drawString(MARGIN, self.y, self.title)
        self.y -= LINE * 0.8
        self.c.setStrokeColorRGB(0.78, 0.35, 0.2)
        self.c.setLineWidth(1.2)
        self.c.line(MARGIN, self.y, PAGE_W - MARGIN, self.y)
        self.y -= LINE * 1.4
        if heading:
            # Shaded section banner, so every page has a clear, visible heading.
            self.c.setFillColorRGB(0.98, 0.93, 0.9)
            self.c.rect(MARGIN, self.y - 2.5 * mm, PAGE_W - 2 * MARGIN, 8 * mm, stroke=0, fill=1)
            self.c.setFillColorRGB(0, 0, 0)
            self.c.setFont("Helvetica-Bold", 12)
            self.c.drawString(MARGIN + 3 * mm, self.y, heading)
            self.y -= LINE * 1.8
        self.c.setFont("Helvetica-Oblique", 8)
        self.c.drawString(MARGIN, 12 * mm, SYNTHETIC_NOTE)
        self.c.drawRightString(PAGE_W - MARGIN, 12 * mm, f"Page {self.page} of {self.total}")

    def box(self, title: str, lines: list[str], top: float) -> None:
        """A bordered note box at a fixed position. Draw it BEFORE the clauses of a page:
        the parser joins wrapped lines onto the preceding clause, so text drawn after the
        last clause would leak into that clause's verbatim text."""
        height = LINE * (len(lines) + 1.6)
        self.c.setStrokeColorRGB(0.6, 0.6, 0.6)
        self.c.setLineWidth(0.8)
        self.c.rect(MARGIN, top - height, PAGE_W - 2 * MARGIN, height, stroke=1, fill=0)
        y = top - LINE
        self.c.setFont("Helvetica-Bold", 10)
        self.c.drawString(MARGIN + 3 * mm, y, title)
        self.c.setFont("Helvetica", 10)
        for line in lines:
            y -= LINE
            self.c.drawString(MARGIN + 3 * mm, y, line)

    def para(self, text: str, bold: bool = False) -> None:
        self.c.setFont("Helvetica-Bold" if bold else BODY_FONT[0], BODY_FONT[1])
        for line in _wrap(text):
            self.c.drawString(MARGIN, self.y, line)
            self.y -= LINE
        self.y -= LINE * 0.5

    def kv(self, key: str, value: str) -> None:
        self.c.setFont(*BODY_FONT)
        self.c.drawString(MARGIN, self.y, f"{key}: {value}")
        self.y -= LINE

    def gap(self, n: float = 1) -> None:
        self.y -= LINE * n

    def save(self) -> None:
        assert self.page == self.total, f"{self.title}: wrote {self.page}/{self.total} pages"
        self.c.save()


def scheme_rules(path: Path) -> None:
    d = Doc(path, "National Scholarship Scheme (Demo) - Rules 2026-27", 3)
    d.new_page("Section 1: Scope and Income Eligibility")
    d.para("Scheme Code: NSP-DEMO-2026. This scheme supports students enrolled in recognised "
           "higher education institutions. All clauses below are binding on applicants.")
    d.para("Clause 1.1 The applicant must be enrolled full-time in a recognised institution "
           "for the academic year 2026-27.")
    d.para("Clause 1.2 Applications close on 2026-12-10. Documents are verified against this "
           "cutoff date.")
    d.para("Clause 2.1 The annual family income of the applicant from all sources must not "
           "exceed INR 250,000. Income is taken from a valid income certificate issued by a "
           "competent authority.")
    d.para("Clause 2.2 Income stated in any other document is not accepted as proof of income.")

    d.new_page("Section 2: Certificate Validity")
    d.para("Clause 3.1 Every certificate must be issued by a competent authority and carry a "
           "visible validity date.")
    d.para("Clause 3.2 Every certificate must remain valid for at least 30 days beyond the "
           "application cutoff date of 2026-12-10. Certificates that expire earlier will be "
           "rejected during verification.")
    d.para("Clause 3.3 A domicile certificate is required to establish state of residence.")

    d.new_page("Section 3: Identity, Name Matching and Academic Merit")
    d.box(
        "Officer's note for Section 3 (not a clause)",
        [
            "- Identity: the marksheet name is compared with the income certificate name.",
            "- Merit: the CGPA is read from the latest grade statement.",
            "- Cure: a notarised affidavit plus a corrected certificate, where available.",
        ],
        top=186 * mm,  # just below Clause 5.1
    )
    d.para("This section sets the identity and merit requirements that apply to every "
           "applicant under this scheme.")
    d.para("Clause 4.1 The applicant's legal name must match exactly across the marksheet and "
           "the income certificate. Initials, abbreviations or spelling variations are treated "
           "as a mismatch.")
    d.para("Clause 4.2 A name mismatch may be cured by submitting a notarised affidavit "
           "declaring that both names refer to the same person, together with a corrected "
           "certificate where available.")
    d.para("Clause 5.1 Academic merit: a minimum CGPA of 6.0 on a 10-point scale is required.")
    d.save()


def income_certificate(path: Path) -> None:
    d = Doc(path, "Income Certificate (Demo) - Office of the Tehsildar, Demo Tehsil", 2)
    d.new_page("Certificate Details")
    d.kv("Certificate No", "INC-DEMO-2026-004417")
    d.kv("Name of Applicant", "Aarav S.")
    d.kv("Father's Name", "Rakesh Demo")
    d.kv("Address", "House 12, Demo Colony, Lucknow, Uttar Pradesh")
    d.kv("Annual Family Income", "INR 2,10,000")
    d.gap()
    d.para("This is to certify that the annual family income of the applicant named above, "
           "from all sources, is as stated. This certificate is issued on the basis of a "
           "self-declaration and a field report.")

    d.new_page("Validity and Authority")
    d.kv("Date of Issue", "2025-12-22")
    d.kv("Valid Until", "2026-12-22")
    d.kv("Issuing Authority", "Tehsildar, Demo Tehsil (fictional office)")
    d.gap()
    d.para("This certificate is valid only up to the date shown above. Renewal must be "
           "requested from the issuing authority before expiry.")
    d.save()


def marksheet(path: Path) -> None:
    d = Doc(path, "Grade Statement (Demo) - Indian Institute of Technology Madras", 2)
    d.new_page("Student Details")
    d.kv("Student Name", "Aarav Sharma")
    d.kv("Roll No", "DEMO22F1000417")
    d.kv("Programme", "BS in Data Science and Applications")
    d.kv("Academic Year", "2025-26")
    d.gap()
    d.para("This grade statement is issued for the purpose of scholarship verification.")

    d.new_page("Academic Performance")
    d.kv("Courses Completed", "24")
    d.kv("Credits Earned", "96")
    d.kv("CGPA", "8.4")
    d.kv("Result", "Pass - Eligible for promotion")
    d.save()


def domicile_certificate(path: Path) -> None:
    d = Doc(path, "Domicile Certificate (Demo) - Government of Uttar Pradesh", 2)
    d.new_page("Certificate Details")
    d.kv("Certificate No", "DOM-DEMO-UP-2025-77120")
    d.kv("Name of Applicant", "Aarav Sharma")
    d.kv("State", "Uttar Pradesh")
    d.kv("District", "Lucknow")
    d.gap()
    d.para("This is to certify that the applicant named above is a permanent resident of the "
           "State of Uttar Pradesh.")

    d.new_page("Validity and Authority")
    d.kv("Date of Issue", "2025-06-15")
    d.kv("Valid Until", "2030-06-14")
    d.kv("Issuing Authority", "District Magistrate, Lucknow (fictional office)")
    d.save()


GENERATORS = {
    "01_scheme_rules_nsp.pdf": scheme_rules,
    "02_income_certificate.pdf": income_certificate,
    "03_marksheet_iitm.pdf": marksheet,
    "04_domicile_cert.pdf": domicile_certificate,
}


def generate(out_dir: Path = HERE) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = []
    for name, fn in GENERATORS.items():
        p = out_dir / name
        fn(p)
        paths.append(p)
    return paths


if __name__ == "__main__":
    target = Path(sys.argv[1]) if len(sys.argv) > 1 else HERE
    for p in generate(target):
        print(f"wrote {p}")
