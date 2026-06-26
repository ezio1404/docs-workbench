"""Extraction job control plane (BE Phase A-5).

Process-isolated by design: Docling/OCR block the GIL, so extraction runs in a
``ProcessPoolExecutor`` — *not* threads, *not* BackgroundTasks. Jobs and
per-file outcomes live in a durable per-vault sqlite ledger under
``<vault>/.airead/jobs/jobs.sqlite3`` so a status survives an API restart. The
passthrough parser keeps this dep-light until A-1/A-2 land; the worker contract
(read → parse → cache → return small metadata) is what Docling will reuse.
"""

from __future__ import annotations

import json
import multiprocessing
import sqlite3
import threading
import time
import uuid
from concurrent.futures import Future, ProcessPoolExecutor
from pathlib import Path

from .cache import cache_put
from .parsers import parser_by_name, parser_for_suffix

JOBS_DIRNAME = "jobs"
TERMINAL = {"succeeded", "failed", "cancelled"}

_SCHEMA = """
CREATE TABLE IF NOT EXISTS jobs (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL,
  total INTEGER NOT NULL DEFAULT 0,
  done INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  cancelled INTEGER NOT NULL DEFAULT 0,
  created_at REAL,
  started_at REAL,
  finished_at REAL,
  error TEXT
);
CREATE TABLE IF NOT EXISTS job_files (
  job_id TEXT NOT NULL,
  path TEXT NOT NULL,
  status TEXT NOT NULL,
  engine TEXT,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_job_files_job ON job_files(job_id);
"""


def _ledger_path(root: Path) -> Path:
    return root / ".airead" / JOBS_DIRNAME / "jobs.sqlite3"


# Top-level so ProcessPoolExecutor can pickle it. Runs in a child process: does
# the CPU work + writes the cache sidecar, returns only small metadata over IPC
# (never the extracted text — that matters once PDFs get large).
def _extract_file(root_str: str, rel_path: str, parser_name: str | None) -> dict:
    root = Path(root_str)
    parser = (parser_by_name(parser_name) if parser_name else None) or parser_for_suffix(Path(rel_path).suffix)
    if parser is None:
        raise ValueError(f"No extraction parser for {rel_path}")
    cached = cache_put(root, rel_path, parser, parser.extract(root / rel_path))
    return {"path": rel_path, "engine": cached.engine, "key": cached.key}


class JobLedger:
    """Durable per-vault job record. One sqlite connection per call keeps it
    trivially thread-safe across the pool's callback thread and request threads;
    ``busy_timeout`` covers the brief contention. A terminal status is sticky —
    late worker callbacks never resurrect a cancelled/finished job."""

    def __init__(self, root: Path) -> None:
        self.path = _ledger_path(root)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with self._conn() as conn:
            conn.executescript(_SCHEMA)

    def _conn(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.path, timeout=10)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout=10000")
        return conn

    def create(self, job_id: str, job_type: str, payload: dict, total: int) -> None:
        now = time.time()
        status = "running" if total else "succeeded"
        finished = None if total else now
        with self._conn() as conn:
            conn.execute(
                "INSERT INTO jobs(id,type,payload_json,status,total,created_at,started_at,finished_at)"
                " VALUES (?,?,?,?,?,?,?,?)",
                (job_id, job_type, json.dumps(payload), status, total, now, now, finished),
            )

    def mark_file(self, job_id: str, path: str, status: str, engine: str | None = None, error: str | None = None) -> None:
        with self._conn() as conn:
            conn.execute(
                "INSERT INTO job_files(job_id,path,status,engine,error) VALUES (?,?,?,?,?)",
                (job_id, path, status, engine, error),
            )
            if status == "succeeded":
                conn.execute("UPDATE jobs SET done = done + 1 WHERE id = ?", (job_id,))
            elif status == "failed":
                conn.execute("UPDATE jobs SET failed = failed + 1 WHERE id = ?", (job_id,))

    def finalize(self, job_id: str) -> None:
        """Set the terminal status once every file is accounted for. No-op if the
        job is already terminal (e.g. cancelled mid-run)."""
        with self._conn() as conn:
            row = conn.execute("SELECT status,total,done,failed FROM jobs WHERE id=?", (job_id,)).fetchone()
            if row is None or row["status"] in TERMINAL:
                return
            if row["done"] + row["failed"] >= row["total"]:
                status = "failed" if row["failed"] else "succeeded"
                conn.execute("UPDATE jobs SET status=?, finished_at=? WHERE id=?", (status, time.time(), job_id))

    def cancel(self, job_id: str) -> bool:
        """Cancellation wins immediately: status becomes ``cancelled`` unless the
        job already finished. In-flight workers run to completion (a process pool
        cannot preempt) but their late callbacks hit the terminal-status guard."""
        with self._conn() as conn:
            row = conn.execute("SELECT status FROM jobs WHERE id=?", (job_id,)).fetchone()
            if row is None or row["status"] in TERMINAL:
                return False
            conn.execute(
                "UPDATE jobs SET status='cancelled', cancelled=1, finished_at=? WHERE id=?",
                (time.time(), job_id),
            )
            return True

    def snapshot(self, job_id: str) -> dict | None:
        with self._conn() as conn:
            row = conn.execute("SELECT * FROM jobs WHERE id=?", (job_id,)).fetchone()
            if row is None:
                return None
            files = conn.execute(
                "SELECT path,status,engine,error FROM job_files WHERE job_id=? ORDER BY rowid", (job_id,)
            ).fetchall()
            snap = dict(row)
            snap["files"] = [dict(f) for f in files]
            return snap


class JobManager:
    """Owns the process pool and the in-memory futures needed for cancellation.
    Durable state lives in each vault's ``JobLedger``; this object is per-process
    and rebuilt on restart."""

    def __init__(self, max_workers: int = 2) -> None:
        # forkserver, not fork: the API server is multi-threaded and forking a
        # multi-threaded process risks child deadlocks (Py3.13 warns). forkserver
        # forks workers from a clean single-threaded server. Falls back to the
        # platform default where forkserver is unavailable (e.g. Windows -> spawn).
        try:
            ctx = multiprocessing.get_context("forkserver")
        except ValueError:  # pragma: no cover - platform-dependent
            ctx = multiprocessing.get_context()
        self._pool = ProcessPoolExecutor(max_workers=max_workers, mp_context=ctx)
        self._lock = threading.Lock()
        self._futures: dict[str, list[Future]] = {}

    def submit(self, root: Path, paths: list[str], parser_name: str | None = None, job_type: str = "extract") -> str:
        ledger = JobLedger(root)
        job_id = uuid.uuid4().hex
        ledger.create(job_id, job_type, {"paths": paths, "parser": parser_name}, total=len(paths))
        futures: list[Future] = []
        for rel in paths:
            fut = self._pool.submit(_extract_file, str(root), rel, parser_name)
            fut.add_done_callback(self._on_done(root, job_id, rel))
            futures.append(fut)
        with self._lock:
            self._futures[job_id] = futures
        return job_id

    def _on_done(self, root: Path, job_id: str, rel: str):
        def _cb(fut: Future) -> None:
            ledger = JobLedger(root)
            if fut.cancelled():
                ledger.mark_file(job_id, rel, "cancelled")
            else:
                try:
                    meta = fut.result()
                    ledger.mark_file(job_id, rel, "succeeded", engine=meta.get("engine"))
                except Exception as exc:  # noqa: BLE001 — worker failures are data, not crashes
                    ledger.mark_file(job_id, rel, "failed", error=str(exc))
            ledger.finalize(job_id)

        return _cb

    def cancel(self, root: Path, job_id: str) -> bool:
        with self._lock:
            futures = list(self._futures.get(job_id, []))
        for fut in futures:
            fut.cancel()  # cancels not-yet-started files; running ones finish
        return JobLedger(root).cancel(job_id)

    def shutdown(self) -> None:
        self._pool.shutdown(cancel_futures=True)
