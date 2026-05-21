from __future__ import annotations

import json
import time
from collections.abc import MutableSequence
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import Annotation, AnnotationCreateRequest, AnnotationListResult, AnnotationUpdateRequest
from .reader_doc_sha import doc_sha, record_timing
from .vault import AIREAD_DIR, Vault, VaultError


ANNOTATION_SCHEMA = "airead.annotations.v1"
TimingEntries = MutableSequence[tuple[str, float]]


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def annotation_document_path(vault: Vault, rel_path: str) -> Path:
    try:
        return vault.safe_path(rel_path, TEXT_DOC_EXTENSIONS)
    except VaultError as exc:
        if Path(str(rel_path).replace("\\", "/")).suffix.lower() not in TEXT_DOC_EXTENSIONS:
            raise VaultError("Annotations are available for Markdown and text files only") from exc
        raise


def annotations_root(vault: Vault) -> Path:
    return (vault.root / AIREAD_DIR / "annotations").resolve()


def annotations_path_for(vault: Vault, rel_path: str) -> Path:
    source = annotation_document_path(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    root = annotations_root(vault)
    target = (root / f"{source_rel}.annotations.json").resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise VaultError(f"Invalid annotation path: {rel_path}") from exc
    return target


def empty_annotation_data(vault: Vault, rel_path: str, timings: TimingEntries | None = None) -> dict:
    source = annotation_document_path(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    return {
        "annotation_schema": ANNOTATION_SCHEMA,
        "doc": source_rel,
        "doc_sha": doc_sha(source, timings),
        "annotations": [],
    }


def read_annotation_data(vault: Vault, rel_path: str, timings: TimingEntries | None = None) -> dict:
    sidecar_started_at = time.perf_counter()
    path = annotations_path_for(vault, rel_path)
    if not path.exists():
        record_timing(timings, "sidecar", sidecar_started_at)
        return empty_annotation_data(vault, rel_path, timings)
    try:
        raw = path.read_text(encoding="utf-8")
    except OSError as exc:
        raise VaultError(f"Annotation file is not readable: {rel_path}") from exc
    record_timing(timings, "sidecar", sidecar_started_at)

    parse_started_at = time.perf_counter()
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as exc:
        raise VaultError(f"Invalid annotation file: {rel_path}") from exc
    record_timing(timings, "parse", parse_started_at)

    if not isinstance(data, dict):
        raise VaultError(f"Invalid annotation file: {rel_path}")
    if data.get("annotation_schema") != ANNOTATION_SCHEMA:
        raise VaultError(f"Unsupported annotation schema: {rel_path}")

    expected_doc = annotation_document_path(vault, rel_path).relative_to(vault.root).as_posix()
    if data.get("doc") != expected_doc:
        raise VaultError(f"Annotation file does not match document: {rel_path}")
    if not isinstance(data.get("annotations"), list):
        raise VaultError(f"Invalid annotation list: {rel_path}")
    return data


def annotation_result(data: dict) -> AnnotationListResult:
    return AnnotationListResult(
        annotation_schema=str(data.get("annotation_schema", ANNOTATION_SCHEMA)),
        doc=str(data.get("doc", "")),
        doc_sha=str(data.get("doc_sha", "")),
        annotations=[Annotation(**item) for item in data.get("annotations", [])],
    )


def write_annotation_data(vault: Vault, rel_path: str, data: dict) -> AnnotationListResult:
    source = annotation_document_path(vault, rel_path)
    data["doc"] = source.relative_to(vault.root).as_posix()
    data["doc_sha"] = doc_sha(source)
    data["annotation_schema"] = ANNOTATION_SCHEMA
    data["annotations"] = [Annotation(**item).model_dump(mode="json") for item in data.get("annotations", [])]
    path = annotations_path_for(vault, rel_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return annotation_result(data)


def validate_offsets(request: AnnotationCreateRequest) -> None:
    if request.end_offset <= request.start_offset:
        raise VaultError("Annotation end_offset must be greater than start_offset")
    if not request.selected_text.strip():
        raise VaultError("Annotation selected_text is required")
    if not request.comment.strip():
        raise VaultError("Annotation comment is required")


def read_annotations(vault: Vault, rel_path: str, timings: TimingEntries | None = None) -> AnnotationListResult:
    return annotation_result(read_annotation_data(vault, rel_path, timings))


def create_annotation(vault: Vault, request: AnnotationCreateRequest) -> AnnotationListResult:
    validate_offsets(request)
    source = annotation_document_path(vault, request.path)
    rel_path = source.relative_to(vault.root).as_posix()
    data = read_annotation_data(vault, rel_path)
    now = utc_timestamp()
    annotation = Annotation(
        id=uuid4().hex,
        path=rel_path,
        comment=request.comment.strip(),
        selected_text=request.selected_text,
        start_offset=request.start_offset,
        end_offset=request.end_offset,
        prefix=request.prefix,
        suffix=request.suffix,
        heading_slug=request.heading_slug,
        heading_title=request.heading_title,
        created_at=now,
        updated_at=now,
        resolved=False,
    )
    data["annotations"] = [*data.get("annotations", []), annotation.model_dump(mode="json")]
    return write_annotation_data(vault, rel_path, data)


def patch_annotation(vault: Vault, rel_path: str, annotation_id: str, request: AnnotationUpdateRequest) -> AnnotationListResult:
    data = read_annotation_data(vault, rel_path)
    updated = False
    annotations: list[dict] = []
    for item in data.get("annotations", []):
        annotation = Annotation(**item)
        if annotation.id == annotation_id:
            if request.comment is not None:
                comment = request.comment.strip()
                if not comment:
                    raise VaultError("Annotation comment is required")
                annotation.comment = comment
            if request.resolved is not None:
                annotation.resolved = request.resolved
            annotation.updated_at = utc_timestamp()
            updated = True
        annotations.append(annotation.model_dump(mode="json"))
    if not updated:
        raise VaultError(f"Annotation not found: {annotation_id}")
    data["annotations"] = annotations
    return write_annotation_data(vault, rel_path, data)


def delete_annotation(vault: Vault, rel_path: str, annotation_id: str) -> AnnotationListResult:
    data = read_annotation_data(vault, rel_path)
    annotations = [Annotation(**item).model_dump(mode="json") for item in data.get("annotations", []) if item.get("id") != annotation_id]
    if len(annotations) == len(data.get("annotations", [])):
        raise VaultError(f"Annotation not found: {annotation_id}")
    data["annotations"] = annotations
    return write_annotation_data(vault, rel_path, data)
