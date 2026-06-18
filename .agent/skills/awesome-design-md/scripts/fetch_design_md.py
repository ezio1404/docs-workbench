#!/usr/bin/env python3
"""Fetch DESIGN.md references from VoltAgent/awesome-design-md."""

from __future__ import annotations

import argparse
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


DEFAULT_OWNER = "VoltAgent"
DEFAULT_REPO = "awesome-design-md"
DEFAULT_REF = "main"

ALIASES = {
    "bmw-motorsport": "bmw-m",
    "cal.com": "cal",
    "linear": "linear.app",
    "mistral": "mistral.ai",
    "opencode": "opencode.ai",
    "runway": "runwayml",
    "the-verge": "theverge",
    "together": "together.ai",
    "together-ai": "together.ai",
    "xai": "x.ai",
}


def normalize_slug(value: str) -> str:
    slug = (
        value.strip()
        .lower()
        .replace("_", "-")
        .replace(" ", "-")
        .replace("/", "-")
    )
    return ALIASES.get(slug, slug)


def request_text(url: str) -> str:
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "docs-workbench-awesome-design-md-skill"},
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset)


def list_slugs(owner: str, repo: str, ref: str) -> list[str]:
    url = (
        f"https://api.github.com/repos/{urllib.parse.quote(owner, safe='')}/"
        f"{urllib.parse.quote(repo, safe='')}/contents/design-md?ref="
        f"{urllib.parse.quote(ref, safe='')}"
    )
    payload = json.loads(request_text(url))
    return sorted(
        item["name"]
        for item in payload
        if item.get("type") == "dir" and isinstance(item.get("name"), str)
    )


def raw_url(owner: str, repo: str, ref: str, slug: str) -> str:
    return (
        f"https://raw.githubusercontent.com/{urllib.parse.quote(owner, safe='')}/"
        f"{urllib.parse.quote(repo, safe='')}/{urllib.parse.quote(ref, safe='')}/"
        f"design-md/{urllib.parse.quote(slug, safe='')}/DESIGN.md"
    )


def destination_path(dest: str) -> Path:
    path = Path(dest)
    if dest.endswith(("/", "\\")) or (path.exists() and path.is_dir()):
        return path / "DESIGN.md"
    return path


def attribution_header(owner: str, repo: str, ref: str, slug: str, url: str) -> str:
    return (
        "<!--\n"
        f"Source: {owner}/{repo} design-md/{slug}/DESIGN.md at {ref}\n"
        "License: MIT; copyright (c) 2026 VoltAgent.\n"
        f"Fetched from: {url}\n"
        "-->\n\n"
    )


def write_output(text: str, dest: str | None, force: bool) -> None:
    if not dest:
        sys.stdout.write(text)
        return

    path = destination_path(dest)
    if path.exists() and not force:
        raise SystemExit(f"Refusing to overwrite existing file: {path}")

    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    print(path)


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="List or fetch DESIGN.md files from VoltAgent/awesome-design-md."
    )
    parser.add_argument("slug", nargs="?", help="Catalog slug, for example mintlify")
    parser.add_argument("--list", action="store_true", help="List available slugs")
    parser.add_argument("--dest", help="Destination file or directory")
    parser.add_argument("--force", action="store_true", help="Overwrite destination")
    parser.add_argument(
        "--raw",
        action="store_true",
        help="Do not prepend source/license attribution",
    )
    parser.add_argument("--owner", default=DEFAULT_OWNER)
    parser.add_argument("--repo", default=DEFAULT_REPO)
    parser.add_argument("--ref", default=DEFAULT_REF)
    return parser


def main() -> int:
    args = build_parser().parse_args()

    try:
        if args.list:
            print("\n".join(list_slugs(args.owner, args.repo, args.ref)))
            return 0

        if not args.slug:
            raise SystemExit("Provide a slug or use --list.")

        slug = normalize_slug(args.slug)
        url = raw_url(args.owner, args.repo, args.ref, slug)
        text = request_text(url)
        if not args.raw:
            text = (
                attribution_header(args.owner, args.repo, args.ref, slug, url) + text
            )

        write_output(text, args.dest, args.force)
        return 0
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            print(
                "DESIGN.md not found. Run with --list to inspect current slugs.",
                file=sys.stderr,
            )
        else:
            print(f"HTTP error {exc.code}: {exc.reason}", file=sys.stderr)
        return 1
    except urllib.error.URLError as exc:
        print(f"Network error: {exc.reason}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
