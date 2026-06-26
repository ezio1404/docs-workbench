"""Extraction lane (BE Phase A).

Infra-first slice: a dep-light passthrough parser (`parsers`), a sidecar cache
(`cache`, A-4), and a process-isolated job control plane (`jobs`, A-5) exposed
over HTTP (`router`). Heavy parsers — Docling (A-1, `[docling]`) and RapidOCR
(A-2, `[ocr]`) — drop into the same seams later without touching this plumbing.
"""
