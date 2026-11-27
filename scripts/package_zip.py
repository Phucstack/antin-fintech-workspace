#!/usr/bin/env python3
"""
Package a clean, secret-free source code archive (deliverables/AnTin_SourceCode.zip)
with automated secret scanning and extraction integrity verification.

Usage:
    python scripts/package_zip.py --out deliverables/AnTin_SourceCode.zip
"""

from __future__ import annotations

import argparse
import fnmatch
import re
import sys
import tempfile
import zipfile
from pathlib import Path

WORKSPACE_ROOT = Path(__file__).resolve().parents[1]

EXCLUDED_DIRS = {
    "node_modules",
    ".next",
    ".git",
    ".vercel",
    "data",
    "qa-artifacts",
    "deliverables",
    "tmp",
    "__pycache__",
    ".pytest_cache",
    ".vscode",
    ".idea",
}

EXCLUDED_FILE_GLOBS = [
    ".env",
    ".env.local",
    ".env.*.local",
    ".env.production",
    ".env.development",
    "*.log",
    "*.tmp",
    "*.tsbuildinfo",
    ".DS_Store",
    "Thumbs.db",
]

BINARY_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".gif",
    ".webp",
    ".ico",
    ".woff",
    ".woff2",
    ".ttf",
    ".otf",
    ".pdf",
    ".mp4",
    ".mp3",
    ".webm",
    ".zip",
    ".gz",
}

# Patterns constructed to detect real leaked credentials without self-matching this script
SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("Google/Gemini API key", re.compile(r"AIza[0-9A-Za-z_\-]{20,}")),
    ("OpenAI/Stripe/Anthropic key", re.compile(r"\bsk-[A-Za-z0-9]{20,}\b")),
    ("GitHub PAT", re.compile(r"\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b")),
    ("AWS Access Key", re.compile(r"\bAKIA[0-9A-Z]{16}\b")),
    (
        "Postgres credential URI",
        re.compile(r"postgres(?:ql)?://[^/\s'\"`@]+:[^/\s'\"`@]+@[A-Za-z0-9.\-]+"),
    ),
    (
        "PEM Private Key",
        re.compile("-----BEGIN " + r"[A-Z ]*PRIVATE KEY-----"),
    ),
]

REQUIRED_ARCHIVE_PATHS = [
    "package.json",
    "README.md",
    ".env.example",
]
REQUIRED_ARCHIVE_DIRS = [
    "src",
    "public",
    "tests",
]


def is_excluded(rel_path: Path) -> bool:
    for part in rel_path.parts[:-1]:
        if part in EXCLUDED_DIRS:
            return True
    name = rel_path.name
    if name in EXCLUDED_DIRS:
        return True
    if name == ".env.example":
        return False
    for pattern in EXCLUDED_FILE_GLOBS:
        if fnmatch.fnmatch(name, pattern):
            return True
    if name.startswith(".env"):
        return True
    return False


def scan_file_for_secrets(file_path: Path, rel_posix: str) -> list[str]:
    if file_path.suffix.lower() in BINARY_EXTENSIONS:
        return []
    try:
        content = file_path.read_text(encoding="utf-8", errors="ignore")
    except Exception:
        return []

    findings: list[str] = []
    for label, regex in SECRET_PATTERNS:
        for match in regex.finditer(content):
            # Ignore obvious placeholder examples in .env.example or docs
            snippet = match.group(0)
            if "example" in snippet.lower() or "your_" in snippet.lower():
                continue
            line_no = content.count("\n", 0, match.start()) + 1
            findings.append(f"{rel_posix}:{line_no} -> matched {label}")
    return findings


def package_source(root: Path, out_zip: Path) -> None:
    out_zip.parent.mkdir(parents=True, exist_ok=True)
    if out_zip.exists():
        out_zip.unlink()

    files_to_pack: list[tuple[Path, str]] = []
    secret_findings: list[str] = []

    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(root)
        if is_excluded(rel):
            continue
        rel_posix = rel.as_posix()
        # Defensive check against any non-example .env file
        if rel.name.startswith(".env") and rel.name != ".env.example":
            secret_findings.append(f"{rel_posix} -> forbidden .env file")
            continue
        secret_findings.extend(scan_file_for_secrets(path, rel_posix))
        files_to_pack.append((path, rel_posix))

    if secret_findings:
        msg = "\n  - ".join(secret_findings)
        raise RuntimeError(
            f"SECRET SCAN FAILED! Refusing to build source archive:\n  - {msg}"
        )

    with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for abs_path, arcname in files_to_pack:
            zf.write(abs_path, arcname=arcname)

    # Extract to temporary verification directory and check integrity
    with tempfile.TemporaryDirectory(prefix="antin_zip_verify_") as tmp_extract:
        verify_root = Path(tmp_extract)
        with zipfile.ZipFile(out_zip, "r") as zf:
            bad = zf.testzip()
            if bad is not None:
                raise RuntimeError(f"Corrupted ZIP member detected: {bad}")
            zf.extractall(verify_root)

        for req_file in REQUIRED_ARCHIVE_PATHS:
            p = verify_root / req_file
            if not p.is_file() or p.stat().st_size == 0:
                raise AssertionError(f"Missing or empty required file in ZIP: {req_file}")

        for req_dir in REQUIRED_ARCHIVE_DIRS:
            d = verify_root / req_dir
            if not d.is_dir() or not any(d.rglob("*")):
                raise AssertionError(f"Missing or empty required directory in ZIP: {req_dir}/")

        for forbidden_dir in ("node_modules", ".next", ".git", ".vercel", "data", "qa-artifacts", "deliverables"):
            if (verify_root / forbidden_dir).exists():
                raise AssertionError(f"Excluded directory leaked into ZIP: {forbidden_dir}/")

        for leaked_env in verify_root.rglob(".env*"):
            if leaked_env.name != ".env.example":
                raise AssertionError(f"Forbidden env file leaked into ZIP: {leaked_env.name}")

    size_kb = out_zip.stat().st_size / 1024.0
    print(
        f"[OK] Clean source archive packaged & verified: {out_zip} "
        f"({len(files_to_pack)} files, {size_kb:.1f} KB, 0 secrets, extract test PASS)",
        flush=True,
    )


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Package clean, secret-scanned source code ZIP for AnTin."
    )
    parser.add_argument(
        "--root",
        default=str(WORKSPACE_ROOT),
        help="Project root directory.",
    )
    parser.add_argument(
        "--out",
        default=str(WORKSPACE_ROOT / "deliverables" / "AnTin_SourceCode.zip"),
        help="Output ZIP file path.",
    )
    args = parser.parse_args()
    package_source(Path(args.root).resolve(), Path(args.out).resolve())
    return 0


if __name__ == "__main__":
    sys.exit(main())
