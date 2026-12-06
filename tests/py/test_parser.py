import json
import subprocess
import sys

import pytest

import generate_demo_pdfs
import parser as pramaan_parser
from parser import (
    CorruptPdfError,
    EmptyPdfError,
    NotAPdfError,
    PdfNotFoundError,
    extract_clauses,
    normalize_date,
    parse_bundle,
    parse_indian_amount,
    parse_pdf,
)

PARSER_PATH = pramaan_parser.__file__


# ---------------------------------------------------------------- demo pack

def test_generator_writes_four_pdfs(demo_dir):
    names = sorted(p.name for p in demo_dir.glob("*.pdf"))
    assert names == sorted(generate_demo_pdfs.GENERATORS)


def test_generator_is_reproducible(tmp_path, demo_dir):
    generate_demo_pdfs.generate(tmp_path)
    for name in generate_demo_pdfs.GENERATORS:
        assert (tmp_path / name).read_bytes() == (demo_dir / name).read_bytes()


def test_every_demo_pdf_is_multi_page_and_marked_synthetic(demo_dir):
    for name in generate_demo_pdfs.GENERATORS:
        doc = parse_pdf(demo_dir / name)
        assert doc["page_count"] >= 2
        assert all("SYNTHETIC DEMO DOCUMENT" in p["raw_text"] for p in doc["pages"])


def test_doc_types_are_classified(demo_dir):
    types = {n: parse_pdf(demo_dir / n)["doc_type"] for n in generate_demo_pdfs.GENERATORS}
    assert types == {
        "01_scheme_rules_nsp.pdf": "scheme_rules",
        "02_income_certificate.pdf": "income_certificate",
        "03_marksheet_iitm.pdf": "marksheet",
        "04_domicile_cert.pdf": "domicile_certificate",
    }


# ---------------------------------------------------------------- scheme clauses

def test_scheme_clauses_land_on_correct_pages(demo_dir):
    doc = parse_pdf(demo_dir / "01_scheme_rules_nsp.pdf")
    where = {c["clause_id"]: p["page_number"] for p in doc["pages"] for c in p["extracted_fields"]["clauses"]}
    assert where["2.1"] == 1
    assert where["3.2"] == 2
    assert where["4.1"] == 3


def test_clause_text_is_verbatim_and_unwrapped(demo_dir):
    doc = parse_pdf(demo_dir / "01_scheme_rules_nsp.pdf")
    c32 = next(c for c in doc["pages"][1]["extracted_fields"]["clauses"] if c["clause_id"] == "3.2")
    assert c32["text"] == (
        "Every certificate must remain valid for at least 30 days beyond the application cutoff "
        "date of 2026-12-10. Certificates that expire earlier will be rejected during verification."
    )
    c21 = next(c for c in doc["pages"][0]["extracted_fields"]["clauses"] if c["clause_id"] == "2.1")
    assert "INR 250,000" in c21["text"]


def test_clause_parser_stops_at_footer_boilerplate():
    text = "Clause 9.1 First line\ncontinues here\nPage 1 of 3\nunrelated footer text"
    assert extract_clauses(text) == [{"clause_id": "9.1", "text": "First line continues here"}]


# ---------------------------------------------------------------- applicant fields

def test_income_certificate_fields_and_pages(demo_dir):
    doc = parse_pdf(demo_dir / "02_income_certificate.pdf")
    p1, p2 = (p["extracted_fields"] for p in doc["pages"])
    assert p1["name"] == "Aarav S."
    assert p1["income_inr"] == 210000
    assert p2["expiry_date"] == "2026-12-22"
    assert p1["expiry_date"] is None


def test_fathers_name_is_not_taken_as_applicant_name(demo_dir):
    doc = parse_pdf(demo_dir / "02_income_certificate.pdf")
    assert doc["pages"][0]["extracted_fields"]["name"] != "Rakesh Demo"


def test_marksheet_and_domicile_fields(demo_dir):
    ms = parse_pdf(demo_dir / "03_marksheet_iitm.pdf")
    assert ms["pages"][0]["extracted_fields"]["name"] == "Aarav Sharma"
    assert ms["pages"][1]["extracted_fields"]["cgpa"] == 8.4
    dom = parse_pdf(demo_dir / "04_domicile_cert.pdf")
    assert dom["pages"][0]["extracted_fields"]["state"] == "Uttar Pradesh"
    assert dom["pages"][1]["extracted_fields"]["expiry_date"] == "2030-06-14"


@pytest.mark.parametrize(
    "raw,expected",
    [("2,10,000", 210000), ("250,000", 250000), ("250001", 250001), ("2,50,000", 250000), ("abc", None)],
)
def test_parse_indian_amount(raw, expected):
    assert parse_indian_amount(raw) == expected


@pytest.mark.parametrize(
    "raw,expected",
    [
        ("2026-12-22", "2026-12-22"),
        ("22-12-2026", "2026-12-22"),
        ("22/12/2026", "2026-12-22"),
        ("2026-02-30", None),
        ("31/13/2026", None),
        ("Dec 22 2026", None),
    ],
)
def test_normalize_date(raw, expected):
    assert normalize_date(raw) == expected


def test_malformed_date_keeps_raw_value(make_pdf):
    path = make_pdf("bad_date.pdf", [["Income Certificate", "Name of Applicant: Test Person", "Valid Until: 31/31/2026"]])
    fields = parse_pdf(path)["pages"][0]["extracted_fields"]
    assert fields["expiry_date"] is None
    assert fields["expiry_date_raw"] == "31/31/2026"


# ---------------------------------------------------------------- typed errors

def test_missing_file_raises_typed_error(tmp_path):
    with pytest.raises(PdfNotFoundError) as exc:
        parse_pdf(tmp_path / "missing.pdf")
    assert exc.value.code == "PDF_NOT_FOUND"


def test_zero_byte_file_is_empty(tmp_path):
    p = tmp_path / "empty.pdf"
    p.write_bytes(b"")
    with pytest.raises(EmptyPdfError):
        parse_pdf(p)


def test_non_pdf_bytes_rejected(tmp_path):
    p = tmp_path / "notes.pdf"
    p.write_text("just some text, not a pdf")
    with pytest.raises(NotAPdfError):
        parse_pdf(p)


def test_corrupt_pdf_raises_typed_error(tmp_path):
    p = tmp_path / "corrupt.pdf"
    p.write_bytes(b"%PDF-1.7\n" + bytes(range(256)) * 8)
    with pytest.raises((CorruptPdfError, EmptyPdfError)):
        parse_pdf(p)


def test_blank_scanned_pdf_is_empty(make_pdf):
    path = make_pdf("blank_scan.pdf", [[], []])
    with pytest.raises(EmptyPdfError) as exc:
        parse_pdf(path)
    assert "no extractable text" in exc.value.message


def test_bundle_reports_errors_without_losing_good_files(demo_dir, tmp_path):
    bad = tmp_path / "bad.pdf"
    bad.write_text("nope")
    out = parse_bundle([str(demo_dir / "03_marksheet_iitm.pdf"), str(bad)])
    assert [d["filename"] for d in out["documents"]] == ["03_marksheet_iitm.pdf"]
    assert out["errors"] == [{"type": "NOT_A_PDF", "filename": "bad.pdf", "message": out["errors"][0]["message"]}]


# ---------------------------------------------------------------- CLI contract

def test_cli_outputs_json_bundle(demo_dir):
    files = [str(demo_dir / n) for n in generate_demo_pdfs.GENERATORS] + [str(demo_dir / "nope.pdf")]
    run = subprocess.run([sys.executable, PARSER_PATH, *files], capture_output=True, text=True, encoding="utf-8")
    assert run.returncode == 0, run.stderr
    out = json.loads(run.stdout)
    assert len(out["documents"]) == 4
    assert out["errors"][0]["type"] == "PDF_NOT_FOUND"


def test_cli_without_args_is_usage_error():
    run = subprocess.run([sys.executable, PARSER_PATH], capture_output=True, text=True)
    assert run.returncode == 2
