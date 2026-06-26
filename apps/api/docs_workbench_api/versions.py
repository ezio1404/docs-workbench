"""Version-aware Compare (BE H-30).

Opt-in per vault via ``<vault>/.airead/config.yaml`` (``versions.enabled: true``).
Groups files that live in the *same folder* and share a logical slug once a date
prefix/suffix or an explicit version marker (``v2``, ``(1)``) is stripped, so
dated/versioned siblings read as one document's history. The existing
sibling-folder Compare (same name across sibling folders) is untouched.
"""

from __future__ import annotations

import re
from pathlib import Path

import yaml

from .models import DocumentSummary

_DATE = r"\d{4}-\d{2}-\d{2}"
_SEP = r"[-_ ]+"


def split_version(stem: str) -> tuple[str, str]:
    """Split a filename stem into ``(logical_slug, version_label)``.

    ``version_label`` is ``""`` for the undated/base file. A bare date stem
    (``2026-05-18``, a daily-note name) has no slug to share, so it is left as
    its own slug and never grouped — that is intentional, not a miss.
    """
    s = stem.strip()
    m = re.match(rf"^({_DATE}){_SEP}(.+)$", s)  # 2026-05-18-foo
    if m:
        return m.group(2), m.group(1)
    m = re.match(rf"^(.+?){_SEP}({_DATE})$", s)  # foo-2026-05-18
    if m:
        return m.group(1), m.group(2)
    m = re.match(rf"^(.+?){_SEP}[vV](\d+)$", s)  # foo-v2
    if m:
        return m.group(1), f"v{int(m.group(2))}"
    m = re.match(r"^(.+?)\s*\((\d+)\)$", s)  # foo (1)
    if m:
        return m.group(1), f"({int(m.group(2))})"
    return s, ""


def slug_key(slug: str) -> str:
    """Case/separator-insensitive grouping key for a logical slug."""
    return re.sub(_SEP, "-", slug.strip().lower())


def version_sort_key(label: str) -> tuple[int, str]:
    """Ascending history order: base (no label) first, then dates, then vN/(N).

    ponytail: numeric labels are zero-padded for a correct v2-before-v10 sort;
    a mixed date+vN group falls back to label string order within each rank.
    """
    if not label:
        return (0, "")
    if re.fullmatch(_DATE, label):
        return (1, label)
    digits = re.sub(r"\D", "", label)
    return (2, digits.zfill(6))


def discover_versions(documents: list[DocumentSummary], base_path: str) -> list[DocumentSummary]:
    """Documents that are versions of ``base_path``: same folder, same extension,
    same logical slug. Ordered oldest→newest (base file first)."""
    base = Path(base_path)
    base_slug = slug_key(split_version(base.stem)[0])
    group = [
        doc
        for doc in documents
        if Path(doc.path).parent == base.parent
        and Path(doc.path).suffix.lower() == base.suffix.lower()
        and slug_key(split_version(Path(doc.path).stem)[0]) == base_slug
    ]
    return sorted(group, key=lambda d: version_sort_key(split_version(Path(d.path).stem)[1]))


def versions_enabled(root: Path) -> bool:
    """Read the opt-in flag from ``<vault>/.airead/config.yaml``; default False."""
    cfg = root / ".airead" / "config.yaml"
    try:
        data = yaml.safe_load(cfg.read_text(encoding="utf-8")) or {}
    except FileNotFoundError:
        return False
    except (OSError, yaml.YAMLError):
        return False
    versions = data.get("versions") if isinstance(data, dict) else None
    return bool(isinstance(versions, dict) and versions.get("enabled", False))
