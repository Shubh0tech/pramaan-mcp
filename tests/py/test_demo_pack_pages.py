"""Every demo page must visibly render content, and every clause the auditor cites must sit
on the page the auditor says it does (auditor.ts: 2.1 p1, 3.2 p2, 4.1 p3, 5.1 p3)."""

import pymupdf
import pytest

from parser import parse_pdf

DEMO_FILES = [
    "01_scheme_rules_nsp.pdf",
    "02_income_certificate.pdf",
    "03_marksheet_iitm.pdf",
    "04_domicile_cert.pdf",
]


def ink_fraction(page) -> float:
    pix = page.get_pixmap(dpi=40, colorspace=pymupdf.csGRAY)
    s = pix.samples
    return sum(1 for b in s if b < 200) / len(s)


@pytest.mark.parametrize("name", DEMO_FILES)
def test_no_demo_page_is_blank(demo_dir, name):
    with pymupdf.open(demo_dir / name) as doc:
        for page in doc:
            body = page.get_text().replace("SYNTHETIC DEMO DOCUMENT", "")
            assert len(body.strip()) > 80, f"{name} page {page.number + 1} has almost no text"
            assert ink_fraction(page) > 0.01  # a title + footer only page is ~0.006, f"{name} page {page.number + 1} renders nearly blank"


def test_scheme_page_3_has_section_3_clauses(demo_dir):
    with pymupdf.open(demo_dir / "01_scheme_rules_nsp.pdf") as doc:
        assert doc.page_count == 3
        text = doc[2].get_text()
    assert "Section 3" in text
    assert "Clause 4.1" in text and "match exactly" in text
    assert "Clause 5.1" in text and "minimum CGPA of 6.0" in text


@pytest.mark.parametrize(
    "clause_id,page,phrase",
    [
        ("2.1", 1, "must not exceed INR 250,000"),
        ("3.2", 2, "at least 30 days beyond"),
        ("3.3", 2, "domicile certificate"),
        ("4.1", 3, "must match exactly"),
        ("5.1", 3, "minimum CGPA of 6.0"),
    ],
)
def test_cited_clauses_are_on_the_cited_page(demo_dir, clause_id, page, phrase):
    doc = parse_pdf(str(demo_dir / "01_scheme_rules_nsp.pdf"))
    where = {
        c["clause_id"]: (p["page_number"], c["text"])
        for p in doc["pages"]
        for c in p["extracted_fields"]["clauses"]
    }
    assert where[clause_id][0] == page
    assert phrase in where[clause_id][1]


def test_note_box_does_not_leak_into_clause_text(demo_dir):
    doc = parse_pdf(str(demo_dir / "01_scheme_rules_nsp.pdf"))
    texts = [c["text"] for p in doc["pages"] for c in p["extracted_fields"]["clauses"]]
    assert not any("Officer's note" in t or "not a clause" in t for t in texts)
    assert texts[-1] == "Academic merit: a minimum CGPA of 6.0 on a 10-point scale is required."
