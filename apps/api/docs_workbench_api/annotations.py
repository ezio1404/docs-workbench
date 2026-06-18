from __future__ import annotations

import json
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from .file_parsers import TEXT_DOC_EXTENSIONS
from .models import Annotation, AnnotationCreateRequest, AnnotationListResult, AnnotationUpdateRequest, VaultAnnotation, VaultAnnotationListResult
from .vault import AIREAD_DIR, Vault, VaultConflictError, VaultError, compute_version_token


ANNOTATION_SCHEMA = "airead.annotations.v1"


def utc_timestamp() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds").replace("+00:00", "Z")


def doc_sha(path: Path) -> str:
    return sha256(path.read_bytes()).hexdigest()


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


def empty_annotation_data(vault: Vault, rel_path: str) -> dict:
    source = annotation_document_path(vault, rel_path)
    source_rel = source.relative_to(vault.root).as_posix()
    return {
        "annotation_schema": ANNOTATION_SCHEMA,
        "doc": source_rel,
        "doc_sha": doc_sha(source),
        "version_token": compute_version_token(source),
        "annotations": [],
    }


def read_annotation_data(vault: Vault, rel_path: str) -> dict:
    path = annotations_path_for(vault, rel_path)
    if not path.exists():
        return empty_annotation_data(vault, rel_path)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise VaultError(f"Invalid annotation file: {rel_path}") from exc
    except OSError as exc:
        raise VaultError(f"Annotation file is not readable: {rel_path}") from exc

    if not isinstance(data, dict):
        raise VaultError(f"Invalid annotation file: {rel_path}")
    if data.get("annotation_schema") != ANNOTATION_SCHEMA:
        raise VaultError(f"Unsupported annotation schema: {rel_path}")

    expected_doc = annotation_document_path(vault, rel_path).relative_to(vault.root).as_posix()
    if data.get("doc") != expected_doc:
        raise VaultError(f"Annotation file does not match document: {rel_path}")
    if not isinstance(data.get("annotations"), list):
        raise VaultError(f"Invalid annotation list: {rel_path}")

    source = annotation_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    data["version_token"] = current_token
    for item in data["annotations"]:
        if not item.get("document_version"):
            item["document_version"] = current_token
    return data


def annotation_result(data: dict) -> AnnotationListResult:
    return AnnotationListResult(
        annotation_schema=str(data.get("annotation_schema", ANNOTATION_SCHEMA)),
        doc=str(data.get("doc", "")),
        doc_sha=str(data.get("doc_sha", "")),
        version_token=str(data.get("version_token", "")),
        annotations=[Annotation(**item) for item in data.get("annotations", [])],
    )


def write_annotation_data(vault: Vault, rel_path: str, data: dict) -> AnnotationListResult:
    source = annotation_document_path(vault, rel_path)
    data["doc"] = source.relative_to(vault.root).as_posix()
    data["doc_sha"] = doc_sha(source)
    data["annotation_schema"] = ANNOTATION_SCHEMA
    data["version_token"] = compute_version_token(source)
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


def _relocate_anchor(content: str, annotation: Annotation) -> tuple[int, int] | None:
    """Find new offsets for an anchor whose stored offsets no longer match."""
    anchored = annotation.prefix + annotation.selected_text + annotation.suffix
    if annotation.prefix or annotation.suffix:
        index = content.find(anchored)
        if index != -1 and content.find(anchored, index + 1) == -1:
            start = index + len(annotation.prefix)
            return start, start + len(annotation.selected_text)
    index = content.find(annotation.selected_text)
    if index != -1 and content.find(annotation.selected_text, index + 1) == -1:
        return index, index + len(annotation.selected_text)
    return None


def revalidate_annotations(vault: Vault, rel_path: str, content: str) -> None:
    """After a document write, flag orphaned anchors as stale (never delete).

    Anchors still valid at their offsets are kept; anchors whose text moved to
    a uniquely identifiable spot are rebased. Best-effort: a broken sidecar
    must never fail the write that triggered revalidation.
    """
    try:
        if not annotations_path_for(vault, rel_path).exists():
            return
        data = read_annotation_data(vault, rel_path)
        changed = False
        annotations: list[dict] = []
        for item in data.get("annotations", []):
            annotation = Annotation(**item)
            if content[annotation.start_offset:annotation.end_offset] != annotation.selected_text:
                relocated = _relocate_anchor(content, annotation)
                if relocated is not None:
                    annotation.start_offset, annotation.end_offset = relocated
                    annotation.stale = False
                else:
                    annotation.stale = True
                changed = True
            elif annotation.stale:
                annotation.stale = False
                changed = True
            annotations.append(annotation.model_dump(mode="json"))
        if changed:
            data["annotations"] = annotations
            write_annotation_data(vault, rel_path, data)
    except (VaultError, OSError, ValueError):
        pass


def read_vault_annotations(vault: Vault, paths: list[str] | None = None) -> VaultAnnotationListResult:
    """Return all annotations across the vault, optionally filtered to given doc paths."""
    root = annotations_root(vault)
    if not root.exists():
        return VaultAnnotationListResult(total=0, items=[])
    path_set = set(paths) if paths is not None else None
    items: list[VaultAnnotation] = []
    for sidecar in sorted(root.rglob("*.annotations.json")):
        try:
            data = json.loads(sidecar.read_text(encoding="utf-8"))
        except (json.JSONDecodeError, OSError):
            continue
        if not isinstance(data, dict):
            continue
        if data.get("annotation_schema") != ANNOTATION_SCHEMA:
            continue
        doc = data.get("doc", "")
        if path_set is not None and doc not in path_set:
            continue
        for raw in data.get("annotations", []):
            try:
                items.append(VaultAnnotation(doc=doc, annotation=Annotation(**raw)))
            except Exception:
                continue
    return VaultAnnotationListResult(total=len(items), items=items)


def read_annotations(vault: Vault, rel_path: str) -> AnnotationListResult:
    return annotation_result(read_annotation_data(vault, rel_path))


def create_annotation(vault: Vault, request: AnnotationCreateRequest) -> AnnotationListResult:
    validate_offsets(request)
    source = annotation_document_path(vault, request.path)
    rel_path = source.relative_to(vault.root).as_posix()
    current_token = compute_version_token(source)
    if request.document_version is not None and request.document_version != current_token:
        raise VaultConflictError(current_token, current_token, "annotation_version_mismatch")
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
        document_version=current_token,
    )
    data["annotations"] = [*data.get("annotations", []), annotation.model_dump(mode="json")]
    return write_annotation_data(vault, rel_path, data)


def patch_annotation(vault: Vault, rel_path: str, annotation_id: str, request: AnnotationUpdateRequest) -> AnnotationListResult:
    source = annotation_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    if request.document_version is not None and request.document_version != current_token:
        raise VaultConflictError(current_token, current_token, "annotation_version_mismatch")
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
            annotation.document_version = current_token
            updated = True
        annotations.append(annotation.model_dump(mode="json"))
    if not updated:
        raise VaultError(f"Annotation not found: {annotation_id}")
    data["annotations"] = annotations
    return write_annotation_data(vault, rel_path, data)


def delete_annotation(vault: Vault, rel_path: str, annotation_id: str, document_version: str | None = None) -> AnnotationListResult:
    source = annotation_document_path(vault, rel_path)
    current_token = compute_version_token(source)
    if document_version is not None and document_version != current_token:
        raise VaultConflictError(current_token, current_token, "annotation_version_mismatch")
    data = read_annotation_data(vault, rel_path)
    annotations = [Annotation(**item).model_dump(mode="json") for item in data.get("annotations", []) if item.get("id") != annotation_id]
    if len(annotations) == len(data.get("annotations", [])):
        raise VaultError(f"Annotation not found: {annotation_id}")
    data["annotations"] = annotations
    return write_annotation_data(vault, rel_path, data)
