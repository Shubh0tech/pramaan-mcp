import sys
from pathlib import Path

import pytest
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "mcp-server" / "src"))
sys.path.insert(0, str(ROOT / "demo-pack"))

import generate_demo_pdfs  # noqa: E402


@pytest.fixture(scope="session")
def demo_dir(tmp_path_factory) -> Path:
    """A fresh copy of the demo pack, generated into a temp dir for each test session."""
    out = tmp_path_factory.mktemp("demo")
    generate_demo_pdfs.generate(out)
    return out


@pytest.fixture
def make_pdf(tmp_path):
    """make_pdf(name, [page1_lines, page2_lines, ...]) -> Path. [] makes a blank page."""

    def _make(name: str, pages: list[list[str]]) -> Path:
        path = tmp_path / name
        c = canvas.Canvas(str(path), pagesize=A4, invariant=1)
        for i, lines in enumerate(pages):
            if i:
                c.showPage()
            y = 800
            for line in lines:
                c.drawString(50, y, line)
                y -= 18
        c.save()
        return path

    return _make
