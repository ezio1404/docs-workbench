from __future__ import annotations

"""`dw` — a pipe-friendly CLI over the docs-workbench vault.

All data flows through the running API (`DOCS_WORKBENCH_API_URL`, default
http://127.0.0.1:8787). Read commands work against today's API; `dw append`
uses the Phase 2 write endpoint with an mtime-checked read-modify-write.

Exit codes:
  0  success
  1  no results / not found (where meaningful) or generic failure
  2  usage error (argparse)
  3  could not reach the API (start the workbench)
  4  write conflict (file changed underneath us)
"""

import argparse
import json
import os
import sys
from typing import Any

from .client import ApiError, Client, ConnectionFailed, DEFAULT_API_URL

EXIT_OK = 0
EXIT_FAIL = 1
EXIT_CONNECTION = 3
EXIT_CONFLICT = 4


def _print_json(value: Any) -> None:
    json.dump(value, sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")


def _vault_id(client: Client, args: argparse.Namespace) -> str:
    return client.resolve_vault_id(args.vault)


def cmd_list(client: Client, args: argparse.Namespace) -> int:
    vault_id = _vault_id(client, args)
    result = client.get("/api/tree", vault_id=vault_id)
    documents = result.get("documents", [])
    if args.path:
        prefix = args.path.strip("/")
        documents = [d for d in documents if d["path"] == prefix or d["path"].startswith(prefix + "/")]
    if args.json:
        _print_json({"documents": documents})
    else:
        for doc in documents:
            print(doc["path"])
    return EXIT_OK if documents else EXIT_FAIL


def cmd_read(client: Client, args: argparse.Namespace) -> int:
    vault_id = _vault_id(client, args)
    result = client.get("/api/read", vault_id=vault_id, path=args.path)
    if args.json:
        _print_json(result)
    else:
        frontmatter = result.get("frontmatter", "")
        if frontmatter:
            sys.stdout.write(frontmatter)
            if not frontmatter.endswith("\n"):
                sys.stdout.write("\n")
        sys.stdout.write(result.get("content", ""))
    return EXIT_OK


def cmd_search(client: Client, args: argparse.Namespace) -> int:
    mode = "regex" if args.regex else ("exact" if args.exact else "fts")
    result = client.get(
        "/api/search",
        vault_id=_vault_id(client, args),
        q=args.query,
        mode=mode,
        limit=args.limit,
    )
    items = result.get("items", [])
    if args.json:
        _print_json(result)
    else:
        for m in items:
            print(f"{m['path']}:{m['line']}: {m['snippet']}")
    return EXIT_OK if items else EXIT_FAIL


def cmd_tags(client: Client, args: argparse.Namespace) -> int:
    vault_id = _vault_id(client, args)
    if args.tag:
        result = client.get(f"/api/tags/{args.tag}/documents", vault_id=vault_id)
        if args.json:
            _print_json(result)
        else:
            for path in result.get("paths", []):
                print(path)
        return EXIT_OK if result.get("paths") else EXIT_FAIL
    result = client.get("/api/tags", vault_id=vault_id)
    tags = result.get("tags", [])
    if args.json:
        _print_json(result)
    else:
        for tag in tags:
            print(f"{tag['count']:>5}  {tag['tag']}")
    return EXIT_OK if tags else EXIT_FAIL


def cmd_backlinks(client: Client, args: argparse.Namespace) -> int:
    result = client.get("/api/backlinks", vault_id=_vault_id(client, args), path=args.path)
    backlinks = result.get("backlinks", [])
    if args.json:
        _print_json(result)
    else:
        for path in backlinks:
            print(path)
    return EXIT_OK if backlinks else EXIT_FAIL


def cmd_append(client: Client, args: argparse.Namespace) -> int:
    vault_id = _vault_id(client, args)
    addition = sys.stdin.read()
    if not addition:
        print("dw append: nothing on stdin", file=sys.stderr)
        return EXIT_FAIL
    current = client.get("/api/files/content", vault_id=vault_id, path=args.path)
    existing = current.get("content", "")
    separator = "" if not existing or existing.endswith("\n") else "\n"
    new_content = existing + separator + addition
    try:
        result = client.post(
            "/api/files/write",
            params={"vault_id": vault_id},
            json_body={
                "path": args.path,
                "content": new_content,
                "expected_mtime_ns": current.get("mtime_ns"),
            },
        )
    except ApiError as exc:
        if exc.status_code == 409:
            print(
                f"dw append: {args.path} changed since it was read; re-run to retry.",
                file=sys.stderr,
            )
            return EXIT_CONFLICT
        raise
    if args.json:
        _print_json(result)
    else:
        print(f"appended to {result['path']} ({result['size']} bytes)")
    return EXIT_OK


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="dw", description="Pipe-friendly CLI over the docs-workbench vault.")
    parser.add_argument(
        "--vault",
        default=os.environ.get("DOCS_WORKBENCH_VAULT", os.getcwd()),
        help="Vault path (or DOCS_WORKBENCH_VAULT; defaults to the current directory).",
    )
    parser.add_argument(
        "--api-url",
        default=os.environ.get("DOCS_WORKBENCH_API_URL", DEFAULT_API_URL),
        help="Workbench API base URL (or DOCS_WORKBENCH_API_URL).",
    )
    parser.add_argument("--json", action="store_true", help="Emit JSON instead of plain text.")
    sub = parser.add_subparsers(dest="command", required=True)

    p_list = sub.add_parser("list", help="List documents in the vault.")
    p_list.add_argument("path", nargs="?", default=None, help="Optional folder prefix to filter by.")
    p_list.set_defaults(func=cmd_list)

    p_read = sub.add_parser("read", help="Print a document's raw content.")
    p_read.add_argument("path")
    p_read.set_defaults(func=cmd_read)

    p_search = sub.add_parser("search", help="Search the vault.")
    p_search.add_argument("query")
    group = p_search.add_mutually_exclusive_group()
    group.add_argument("--regex", action="store_true", help="ripgrep regex line search.")
    group.add_argument("--exact", action="store_true", help="ripgrep literal line search.")
    p_search.add_argument("--limit", type=int, default=50)
    p_search.set_defaults(func=cmd_search)

    p_tags = sub.add_parser("tags", help="List tags, or documents for a tag.")
    p_tags.add_argument("tag", nargs="?", default=None)
    p_tags.set_defaults(func=cmd_tags)

    p_backlinks = sub.add_parser("backlinks", help="List documents linking to a path.")
    p_backlinks.add_argument("path")
    p_backlinks.set_defaults(func=cmd_backlinks)

    p_append = sub.add_parser("append", help="Append stdin to a document (mtime-checked).")
    p_append.add_argument("path")
    p_append.set_defaults(func=cmd_append)

    return parser


def main(argv: list[str] | None = None, client: Client | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    active = client or Client(args.api_url)
    try:
        return args.func(active, args)
    except ConnectionFailed as exc:
        print(str(exc), file=sys.stderr)
        return EXIT_CONNECTION
    except ApiError as exc:
        print(f"dw: {exc.detail}", file=sys.stderr)
        return EXIT_FAIL


if __name__ == "__main__":
    raise SystemExit(main())
