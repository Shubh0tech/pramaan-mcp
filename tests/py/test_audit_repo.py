"""The pre-publication audit must catch secrets and personal data, and the repo must pass it.

Positive samples are assembled at runtime so this file never contains a real-looking secret.
"""

import random
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))

import audit_repo  # noqa: E402
from audit_repo import _D, _P, SECRET_FILE_RE, scan_text, verhoeff_valid  # noqa: E402

_INV = [0, 4, 3, 2, 1, 5, 6, 7, 8, 9]


def make_aadhaar_like(seed: int) -> str:
    """A 12-digit number with a valid Verhoeff check digit (synthetic)."""
    rnd = random.Random(seed)
    body = str(rnd.randint(2, 9)) + "".join(str(rnd.randint(0, 9)) for _ in range(10))
    c = 0
    for i, ch in enumerate(reversed(body)):
        c = _D[c][_P[(i + 1) % 8][int(ch)]]
    return body + str(_INV[c])


def kinds(text: str) -> set[str]:
    return {h.kind for h in scan_text(text, "sample")}


@pytest.mark.parametrize(
    "sample,kind",
    [
        ("key = " + "sk-ant-" + "api03-" + "x" * 40, "Anthropic API key"),
        ("AIza" + "B" * 35, "Google API key"),
        ("ghp_" + "a1" * 18, "GitHub token"),
        ("AKIA" + "ABCDEFGHIJ234567", "AWS access key"),
        ("-----BEGIN " + "RSA PRIVATE KEY-----", "Private key block"),
        ('api_key = "' + "q9" * 10 + '"', "Hard-coded credential"),
    ],
    # Readable ids, so the fake secrets never end up in test names or reports.
    ids=["anthropic", "google", "github", "aws", "private-key", "hardcoded"],
)
def test_detects_secrets(sample, kind):
    assert kind in kinds(sample)


def test_detects_checksum_valid_aadhaar_but_not_random_digits():
    num = make_aadhaar_like(7)
    assert verhoeff_valid(num)
    assert "Aadhaar-format number (checksum valid)" in kinds(f"UID {num[:4]} {num[4:8]} {num[8:]}")
    bad = num[:-1] + str((int(num[-1]) + 1) % 10)
    assert not any(k.startswith("Aadhaar") for k in kinds(bad))


def test_detects_pan_email_and_mobile():
    pan = "ABC" + "P" + "X" + "1234" + "Z"
    assert "PAN-format ID" in kinds(f"PAN {pan}")
    assert "Email address" in kinds("contact " + "student.real" + "@" + "gmail.com")
    assert "Indian mobile number" in kinds("call +91 " + "98765" + "43210")


def test_allows_github_noreply_addresses():
    assert kinds("Author: Dev <12345+someone" + "@users.noreply.github.com>") == set()


def test_allows_safe_emails_and_demo_ids():
    text = "Co-Authored-By: Claude <noreply" + "@anthropic.com>\nCertificate No: INC-DEMO-2026-004417\nRoll No: DEMO22F1000417"
    assert kinds(text) == set()


@pytest.mark.parametrize("path", [".env", "web-app/.env.local", "keys/server.pem", "id_rsa", "credentials.json"])
def test_flags_secret_file_names(path):
    assert SECRET_FILE_RE.search(path)


def test_repository_is_clean():
    result = audit_repo.run_audit()
    assert result["secret_files"] == []
    assert [f"{h.where}:{h.line} {h.kind}" for h in result["hits"]] == []
