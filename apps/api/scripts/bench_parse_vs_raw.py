"""Benchmark the parsed read path (/api/read -> vault.read) against the raw read
path (/api/files/content -> read_text_file), plus the per-request scan_fingerprint
cost. Informs whether gating the server parser on the editor's default mode
(source/split skip parse) is worth the wiring.

Usage:
    uv run python scripts/bench_parse_vs_raw.py [VAULT_ROOT] [--sample N]

VAULT_ROOT defaults to the repo's own ai_docs vault (fast ext4). Point it at the
real /mnt/c OneDrive vault to measure the slow-mount tax on top of parse cost.
"""

from __future__ import annotations

import argparse
import statistics
import time
from pathlib import Path

from docs_workbench_api import vault as V
from docs_workbench_api.file_ops import read_text_file
from docs_workbench_api.vault import Vault


def _clear_caches() -> None:
    V.parse_document_cached.cache_clear()
    V.scan_cached.cache_clear()
    V.wikilink_candidates_cached.cache_clear()
    with V._fingerprint_cache_lock:
        V._fingerprint_cache.clear()


def _time(fn, *args) -> tuple[float, object]:
    t0 = time.perf_counter()
    out = fn(*args)
    return (time.perf_counter() - t0) * 1000.0, out  # ms


def _summarize(label: str, samples: list[float]) -> None:
    if not samples:
        print(f"  {label:<28} (no samples)")
        return
    p50 = statistics.median(samples)
    p95 = sorted(samples)[min(len(samples) - 1, int(len(samples) * 0.95))]
    print(
        f"  {label:<28} n={len(samples):>4}  "
        f"mean={statistics.fmean(samples):7.2f}ms  "
        f"p50={p50:7.2f}ms  p95={p95:7.2f}ms  "
        f"total={sum(samples):8.1f}ms"
    )


def main() -> None:
    ap = argparse.ArgumentParser()
    repo_ai_docs = Path(__file__).resolve().parents[3] / "ai_docs"
    ap.add_argument("vault_root", nargs="?", default=str(repo_ai_docs))
    ap.add_argument("--sample", type=int, default=60, help="max .md docs to time")
    args = ap.parse_args()

    vault = Vault.from_input(args.vault_root)
    root = vault.root
    print(f"vault root: {root}")

    # --- scan_fingerprint: the per-request filesystem touch every read pays ---
    _clear_caches()
    cold_ms, fp = _time(V.scan_fingerprint, root)
    warm_ms, _ = _time(V.scan_fingerprint, root)  # within TTL -> cache hit
    print(f"\nscan_fingerprint: cold={cold_ms:.2f}ms  warm(cached)={warm_ms:.4f}ms  "
          f"({len(fp)} entries)")

    # Collect a sample of .md docs from the fingerprint.
    md_rel = [rel for (rel, _m, size) in fp if size != -1 and rel.lower().endswith(".md")]
    md_rel = md_rel[: args.sample]
    print(f"sampling {len(md_rel)} .md documents\n")

    raw_cold, raw_warm, parse_cold, parse_warm = [], [], [], []

    for rel in md_rel:
        # RAW path (no parse): /api/files/content -> read_text_file
        _clear_caches()
        ms, _ = _time(read_text_file, vault, rel)
        raw_cold.append(ms)
        ms, _ = _time(read_text_file, vault, rel)
        raw_warm.append(ms)

        # PARSED path: /api/read -> vault.read (parse + summary + metadata)
        _clear_caches()
        try:
            ms, _ = _time(vault.read, rel)
            parse_cold.append(ms)
            ms, _ = _time(vault.read, rel)  # LRU-cached parse
            parse_warm.append(ms)
        except Exception as exc:  # noqa: BLE001 - skip unreadable docs, keep going
            print(f"  skip {rel}: {exc}")

    print("RAW read (read_text_file, no parse):")
    _summarize("cold", raw_cold)
    _summarize("warm", raw_warm)
    print("\nPARSED read (vault.read = parse+summary+metadata):")
    _summarize("cold", parse_cold)
    _summarize("warm (LRU parse hit)", parse_warm)

    if raw_cold and parse_cold:
        raw_med = statistics.median(raw_cold)
        parse_med = statistics.median(parse_cold)
        print(f"\nparse overhead per doc (cold, p50): "
              f"{parse_med - raw_med:+.2f}ms  ({parse_med / raw_med:.1f}x raw)")
        print("note: HTTP transport (uvicorn roundtrip + JSON encode) is NOT measured "
              "here; run against a live server to add that layer.")


if __name__ == "__main__":
    main()
