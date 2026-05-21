from __future__ import annotations

import time
from collections.abc import MutableSequence
from hashlib import sha256
from pathlib import Path
from threading import Lock


TimingEntries = MutableSequence[tuple[str, float]]

_MAX_CACHE_SIZE = 512
_cache: dict[tuple[str, int, int], str] = {}
_lock = Lock()


def record_timing(timings: TimingEntries | None, name: str, started_at: float) -> None:
    if timings is None:
        return
    timings.append((name, max(0.0, (time.perf_counter() - started_at) * 1000)))


def doc_sha(path: Path, timings: TimingEntries | None = None) -> str:
    status = path.stat()
    key = (path.as_posix(), status.st_mtime_ns, status.st_size)
    with _lock:
        cached = _cache.get(key)
    if cached is not None:
        return cached

    started_at = time.perf_counter()
    digest = sha256(path.read_bytes()).hexdigest()
    record_timing(timings, "doc_sha", started_at)

    with _lock:
        if len(_cache) >= _MAX_CACHE_SIZE:
            _cache.pop(next(iter(_cache)))
        _cache[key] = digest
    return digest
