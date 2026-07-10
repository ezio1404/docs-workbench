import type { ReaderSearchHighlight } from "@/components/ReaderWorkspace";
import type { SearchNotebookScope, SearchScopeMode } from "@/features/search/SearchProvider";
import type { ReadResult, SearchMatch, SearchMode } from "@/lib/api";
import type { SearchHitUrlState } from "@/lib/urlState";
import type { CurrentSubject } from "@/lib/workbench";

export function compactSearchMatchKind(kind: string): SearchHitUrlState["matchKind"] {
  if (kind === "title" || kind === "heading" || kind === "body") return kind;
  return undefined;
}

function lineStartOffset(content: string, line: number) {
  if (line <= 1) return 0;
  let offset = 0;
  for (let currentLine = 1; currentLine < line; currentLine += 1) {
    const nextBreak = content.indexOf("\n", offset);
    if (nextBreak < 0) return 0;
    offset = nextBreak + 1;
  }
  return offset;
}

function caseInsensitiveIndexOf(value: string, needle: string, fromIndex = 0) {
  return value.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase(), fromIndex);
}

function searchMatchHighlightText(match: SearchMatch, query: string, highlightIndex: number) {
  const snippet = match.snippet || match.text;
  const highlight = match.highlights[highlightIndex] || match.highlights[0];
  if (highlight) {
    const start = Math.max(0, Math.min(snippet.length, highlight.start));
    const end = Math.max(start, Math.min(snippet.length, highlight.end));
    const selected = snippet.slice(start, end).trim();
    if (selected) return selected;
  }
  return query.trim() || match.text.trim();
}

export function readerSearchHighlightFromMatch(
  match: SearchMatch,
  document: ReadResult,
  query: string,
  highlightIndex = 0,
): ReaderSearchHighlight | null {
  const selectedText = searchMatchHighlightText(match, query, highlightIndex);
  if (!selectedText) return null;
  const sourceText = match.text || match.snippet || selectedText;
  const sourceIndex = caseInsensitiveIndexOf(sourceText, selectedText);
  const prefix = sourceIndex >= 0 ? sourceText.slice(Math.max(0, sourceIndex - 72), sourceIndex) : "";
  const suffix = sourceIndex >= 0 ? sourceText.slice(sourceIndex + selectedText.length, sourceIndex + selectedText.length + 72) : "";
  const startOffset = lineStartOffset(document.content, match.line) + Math.max(0, sourceIndex);
  return {
    id: ["search", match.path, match.line, match.match_kind, highlightIndex, selectedText].join(":"),
    path: match.path,
    query: query.trim(),
    line: match.line,
    matchKind: match.match_kind,
    highlightIndex,
    selected_text: selectedText,
    start_offset: startOffset,
    end_offset: startOffset + selectedText.length,
    prefix,
    suffix,
    heading_slug: match.heading_slug || null,
    heading_title: match.heading || null,
  };
}

export function matchesSearchHitUrl(match: SearchMatch, path: string, searchHit: SearchHitUrlState) {
  if (match.path !== path || match.line !== searchHit.line) return false;
  if (searchHit.matchKind && compactSearchMatchKind(match.match_kind) !== searchHit.matchKind) return false;
  return true;
}

export function headingFromSearchMatch(document: ReadResult, match: SearchMatch) {
  return (
    (match.heading_slug
      ? document.headings.find((item) => item.slug === match.heading_slug)
      : undefined) ||
    (match.heading_line
      ? document.headings.find((item) => item.line === match.heading_line)
      : undefined) ||
    (match.heading
      ? document.headings.find((item) => item.title === match.heading)
      : undefined) ||
    null
  );
}

export type SearchRunOptions = {
  query?: string;
  activatePage?: boolean;
  fresh?: boolean;
  offset?: number;
  limit?: number;
  sourceFilter?: string;
  extensionFilter?: string;
  kindFilter?: string;
  mode?: SearchMode;
  scopeMode?: SearchScopeMode;
  scopeSubject?: CurrentSubject | null;
  savedSetPaths?: string[];
  notebook?: SearchNotebookScope | null;
};
