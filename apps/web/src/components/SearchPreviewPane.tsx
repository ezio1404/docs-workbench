import { ExternalLink, Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { headingFromSearchMatch } from "@/features/search/searchHelpers";
import { useVault } from "@/features/vault/VaultProvider";
import { readDocument, type DocumentSummary, type ReadResult, type SearchMatch } from "@/lib/api";
import { renderMarkdownWithMetadata } from "@/lib/markdown";
import { headingDomId } from "@/lib/markdown/shared";
import { isViewOnlyDocument } from "@/lib/workbench";

// Read-only in-place preview so clicking a search hit no longer redirects away.
// Renders the same markdown as the Reader; "Open in Reader" is the full-fidelity
// path (marks, images, mermaid). ponytail: empty assetsByPath here, so
// vault-asset images fall back — acceptable for a preview, Reader shows them.
export function SearchPreviewPane({
  match,
  documentsByPath,
  onOpenInReader,
  onClose,
}: {
  match: SearchMatch;
  documentsByPath: Record<string, DocumentSummary>;
  onOpenInReader: () => void;
  onClose: () => void;
}) {
  const { vaultId } = useVault();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [document, setDocument] = useState<ReadResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!vaultId) return undefined;
    let cancelled = false;
    setLoading(true);
    setError("");
    setDocument(null);
    readDocument(vaultId, match.path)
      .then((result) => {
        if (!cancelled) setDocument(result);
      })
      .catch((loadError) => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : "Could not load preview");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [vaultId, match.path]);

  const viewOnly = document ? isViewOnlyDocument(document) : false;
  const html =
    document && !viewOnly && document.renderer !== "text"
      ? renderMarkdownWithMetadata(document.content, document.renderer === "obsidian", document.headings, {
          assetsByPath: {},
          currentPath: match.path,
          documentsByPath,
          vaultId,
        }).html
      : "";

  // Scroll to the matched heading once its section is in the DOM.
  useEffect(() => {
    if (!document) return;
    const container = scrollRef.current;
    if (!container) return;
    const heading = headingFromSearchMatch(document, match);
    window.requestAnimationFrame(() => {
      if (heading) {
        container.querySelector<HTMLElement>(`#${headingDomId(heading)}`)?.scrollIntoView({ block: "start" });
      } else {
        container.scrollTo({ top: 0 });
      }
    });
  }, [document, match]);

  return (
    <aside className="flex w-full min-w-0 flex-col self-start rounded-md border bg-background lg:sticky lg:top-0 lg:w-[46%] lg:shrink-0">
      <header className="flex items-center justify-between gap-2 border-b bg-background p-2">
        <span className="truncate text-sm font-semibold" title={match.path}>
          {match.path}
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <Button variant="secondary" size="sm" onClick={onOpenInReader}>
            <ExternalLink className="h-4 w-4" />
            Open in Reader
          </Button>
          <Button variant="ghost" size="icon" aria-label="Close preview" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </header>
      <div
        ref={scrollRef}
        className="max-h-[70vh] min-h-[280px] overflow-auto"
        onClickCapture={(event) => {
          // Inert preview: don't let in-doc links navigate the browser.
          if ((event.target as HTMLElement)?.closest?.("a")) event.preventDefault();
        }}
      >
        {loading && (
          <div className="flex min-h-[280px] items-center justify-center p-8 text-sm text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading preview…
          </div>
        )}
        {error && <div className="p-4 text-sm text-destructive">{error}</div>}
        {document &&
          !loading &&
          (viewOnly ? (
            <div className="p-6 text-sm text-muted-foreground">Preview not available for this file type. Use “Open in Reader”.</div>
          ) : document.renderer === "text" ? (
            <pre className="whitespace-pre-wrap p-5 font-mono text-sm leading-6">{document.content}</pre>
          ) : (
            <article className="markdown-body p-5" dangerouslySetInnerHTML={{ __html: html }} />
          ))}
      </div>
    </aside>
  );
}
