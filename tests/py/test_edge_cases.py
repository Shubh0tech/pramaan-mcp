"""Parser behaviour on the QA edge-case PDFs (tests/fixtures/make_edge_pdfs.py)."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "fixtures"))

import make_edge_pdfs  # noqa: E402
from parser import EmptyPdfError, parse_bundle, parse_pdf  # noqa: E402


@pytest.fixture(scope="module")
def edge(tmp_path_factory) -> Path:
    out = tmp_path_factory.mktemp("edge")
    make_edge_pdfs.generate(out)
    return out


def test_blank_scan_has_pages_but_no_text(edge):
    with pytest.raises(EmptyPdfError) as exc:
        parse_pdf(edge / "edge_blank_scan.pdf")
    assert exc.value.code == "EMPTY_PDF"


def test_blank_scan_in_bundle_does_not_block_other_files(edge, demo_dir):
    out = parse_bundle([str(edge / "edge_blank_scan.pdf"), str(demo_dir / "03_marksheet_iitm.pdf")])
    assert [d["filename"] for d in out["documents"]] == ["03_marksheet_iitm.pdf"]
    assert out["errors"][0]["type"] == "EMPTY_PDF"


def test_malformed_date_is_kept_raw_and_not_normalised(edge):
    fields = parse_pdf(edge / "edge_income_malformed_date.pdf")["pages"][1]["extracted_fields"]
    assert fields["expiry_date"] is None
    assert fields["expiry_date_raw"] == "31/31/2026"


@pytest.mark.parametrize("name,expected", [("edge_income_exact_limit.pdf", 250000), ("edge_income_one_over.pdf", 250001)])
def test_boundary_incomes_parse_from_indian_format(edge, name, expected):
    assert parse_pdf(edge / name)["pages"][0]["extracted_fields"]["income_inr"] == expected


def test_other_scheme_is_parsed_verbatim_without_inventing_rules(edge):
    doc = parse_pdf(edge / "edge_other_scheme_rules.pdf")
    assert doc["doc_type"] == "scheme_rules"
    clauses = {c["clause_id"]: c["text"] for p in doc["pages"] for c in p["extracted_fields"]["clauses"]}
    assert set(clauses) == {"1.1", "2.1", "3.2", "7.1"}
    assert "INR" not in clauses["2.1"]
    assert "days" not in clauses["3.2"]


def test_unrelated_text_pdf_is_classified_unknown(make_pdf):
    path = make_pdf("letter.pdf", [["Dear Sir,", "Please find attached my documents.", "Regards"]])
    assert parse_pdf(path)["doc_type"] == "unknown"
