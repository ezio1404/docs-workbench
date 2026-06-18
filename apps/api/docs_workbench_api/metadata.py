"""Open, provenance-tagged metadata model — Layer 1 (ADR-009).

Parses *all* frontmatter keys into a schema-free property bag of
``MetadataField``s, inferring a render ``type`` from each value's shape rather
than from a declared schema. Unknown keys are first-class, not dropped.

YAML is the primary parser (handles nested objects, inline/block lists, typed
scalars); the regex helpers in ``vault`` are a fallback when a document's
frontmatter is not valid YAML, so a malformed header still yields the scalar
keys it can.
"""

from __future__ import annotations

import datetime
import re
from typing import Any

import yaml

from .models import MetadataField

_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?$")
_NUMBER_RE = re.compile(r"^-?\d+(\.\d+)?$")
_URL_PREFIXES = ("http://", "https://")


def infer_string_type(text: str) -> str:
    """Infer a render type from a bare string (no Python type information).

    Used for the regex fallback and for path/sidecar sources (Phase 2+), where
    values arrive as plain text. Conservative on purpose — only an unambiguous
    shape claims a non-text type.
    """
    stripped = text.strip()
    if not stripped:
        return "text"
    if stripped.startswith(_URL_PREFIXES):
        return "url"
    if _DATE_RE.match(stripped):
        return "date"
    if stripped.lower() in {"true", "false"}:
        return "bool"
    if _NUMBER_RE.match(stripped):
        return "number"
    return "text"


def infer_scalar_type(value: Any) -> str:
    """Infer a render type from a YAML-parsed scalar, using its Python type."""
    if isinstance(value, bool):
        return "bool"
    if isinstance(value, (int, float)):
        return "number"
    if isinstance(value, (datetime.datetime, datetime.date)):
        return "date"
    return infer_string_type(_stringify(value))


def _stringify(value: Any) -> str:
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (datetime.datetime, datetime.date)):
        return value.isoformat()
    if value is None:
        return ""
    return str(value)


def _flatten(prefix: str, obj: dict[Any, Any], out: list[tuple[str, Any]]) -> None:
    """Flatten nested mappings into dotted keys (``author.name``)."""
    for key, value in obj.items():
        dotted = f"{prefix}.{key}" if prefix else str(key)
        if isinstance(value, dict):
            _flatten(dotted, value, out)
        else:
            out.append((dotted, value))


def _build_field(key: str, value: Any, source: str = "frontmatter") -> MetadataField:
    if isinstance(value, list):
        values = [_stringify(item) for item in value]
        return MetadataField(
            key=key,
            values=values,
            type="list",
            source=source,
            raw=", ".join(values),
        )
    if value is None:
        return MetadataField(key=key, values=[], type="text", source=source, raw="")
    raw = _stringify(value)
    return MetadataField(
        key=key,
        values=[raw],
        type=infer_scalar_type(value),
        source=source,
        raw=raw,
    )


def _regex_fallback(frontmatter: str, source: str) -> list[MetadataField]:
    """Degraded path for non-YAML frontmatter: scalar keys only, typed by shape."""
    # Lazy import avoids a circular import at module load (vault imports metadata).
    from .vault import frontmatter_scalars

    fields: list[MetadataField] = []
    for key, raw in frontmatter_scalars(frontmatter).items():
        fields.append(
            MetadataField(
                key=key,
                values=[raw] if raw else [],
                type=infer_string_type(raw),
                source=source,
                raw=raw,
            )
        )
    return fields


def build_frontmatter_metadata(
    frontmatter: str, source: str = "frontmatter"
) -> list[MetadataField]:
    """Build the open property bag from a frontmatter block.

    ``source`` tags provenance: ``"frontmatter"`` for the document's own header,
    ``"sidecar"`` when parsing a sibling ``metadata.md`` (Phase 2).
    """
    if not frontmatter.strip():
        return []
    try:
        parsed = yaml.safe_load(frontmatter)
    except yaml.YAMLError:
        return _regex_fallback(frontmatter, source)
    if not isinstance(parsed, dict):
        return _regex_fallback(frontmatter, source)

    flattened: list[tuple[str, Any]] = []
    _flatten("", parsed, flattened)
    return [_build_field(key, value, source) for key, value in flattened]


# A folder/file name like ``2026-06-08-pg-cron-postgresql-job-scheduler``
# encodes a captured artifact's date and slug (ADR-009 path-encoded source).
_PATH_DATE_SLUG_RE = re.compile(r"^(\d{4}-\d{2}-\d{2})[-_ ](.+)$")


def build_path_metadata(rel_path: str) -> list[MetadataField]:
    """Derive ``date`` + ``slug`` fields encoded in the path, with ``source="path"``.

    The filename stem is checked first, then the parent folder name (the snapshot
    layout puts the date+slug on the folder). Conservative: only an unambiguous
    ``YYYY-MM-DD-<slug>`` shape yields fields; anything else yields none.
    """
    from pathlib import PurePosixPath

    path = PurePosixPath(rel_path)
    for name in (path.stem, path.parent.name):
        match = _PATH_DATE_SLUG_RE.match(name)
        if not match:
            continue
        date, slug = match.group(1), match.group(2)
        return [
            MetadataField(
                key="date", values=[date], type="date", source="path", raw=date
            ),
            MetadataField(
                key="slug", values=[slug], type="text", source="path", raw=slug
            ),
        ]
    return []
