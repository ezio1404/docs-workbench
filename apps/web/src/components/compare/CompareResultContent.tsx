import { FolderOpen, Pencil } from "lucide-react";
import { memo, useMemo, useRef } from "react";

import { Button } from "@/components/ui/button";
import type { AssetSummary, CompareResult, DocumentSummary } from "@/lib/api";
import { renderMarkdown } from "@/lib/markdown";
import type { MarkdownRenderContext } from "@/lib/markdown/shared";
import { equalColumns, type MarkdownClickHandler, parseFrontmatterRows } from "@/lib/workbench";

const CompareMarkdownPane = memo(function CompareMarkdownPane({
  assetsByPath,
  documentsByPath,
  onMarkdownClick,
  onScroll,
  pane,
  paneRef,
  vaultId,
}: {
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  onMarkdownClick: MarkdownClickHandler;
  onScroll: () => void;
  pane: CompareResult["panes"][number];
  paneRef: (element: HTMLDivElement | null) => void;
  vaultId: string;
}) {
  const renderedMarkdown = useMemo(() => {
    const markdownContext: MarkdownRenderContext = { assetsByPath, currentPath: pane.path, documentsByPath, vaultId };
    return renderMarkdown(pane.content, pane.renderer === "obsidian", pane.headings, markdownContext);
  }, [assetsByPath, documentsByPath, pane.content, pane.headings, pane.path, pane.renderer, vaultId]);
  // Memoize the wrapper: React 19 re-sets innerHTML on any new
  // dangerouslySetInnerHTML object (ignoring __html), which would rebuild the pane
  // on every scroll-sync re-render (see 2026-06-16 scroll-jank case study).
  const htmlProps = useMemo(() => ({ __html: renderedMarkdown }), [renderedMarkdown]);

  return (
    <div
      ref={paneRef}
      className="markdown-body h-[calc(100vh-220px)] overflow-auto p-4"
      onClick={onMarkdownClick}
      onScroll={onScroll}
      dangerouslySetInnerHTML={htmlProps}
    />
  );
});

const CompareUnifiedPane = memo(function CompareUnifiedPane({
  content,
  onMarkdownClick,
}: {
  content: string;
  onMarkdownClick: MarkdownClickHandler;
}) {
  const htmlProps = useMemo(() => ({ __html: renderMarkdown(content) }), [content]);
  return (
    <article
      className="markdown-body rounded-lg border bg-background p-6"
      onClick={onMarkdownClick}
      dangerouslySetInnerHTML={htmlProps}
    />
  );
});

function CompareView({
  assetsByPath,
  documentsByPath,
  onMarkdownClick,
  onOpenFile,
  onRevealDocument,
  result,
  syncScroll,
  vaultId,
}: {
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  onMarkdownClick: MarkdownClickHandler;
  onOpenFile: (path: string) => void;
  onRevealDocument: (path: string) => void;
  result: CompareResult;
  syncScroll: boolean;
  vaultId: string;
}) {
  const panes = useRef<Array<HTMLDivElement | null>>([]);
  const isSyncing = useRef(false);

  const handleScroll = (index: number) => {
    if (!syncScroll || isSyncing.current) return;
    const source = panes.current[index];
    if (!source) return;
    const ratio = source.scrollTop / Math.max(1, source.scrollHeight - source.clientHeight);
    isSyncing.current = true;
    panes.current.forEach((pane, paneIndex) => {
      if (!pane || paneIndex === index) return;
      pane.scrollTop = ratio * Math.max(1, pane.scrollHeight - pane.clientHeight);
    });
    window.requestAnimationFrame(() => {
      isSyncing.current = false;
    });
  };

  return (
    <div className="grid h-full gap-3" style={{ gridTemplateColumns: equalColumns(result.panes.length) }}>
      {result.panes.map((pane, index) => {
        const metadataRows = parseFrontmatterRows(pane.frontmatter || "");
        return (
          <section key={pane.path} className="min-w-0 overflow-hidden rounded-lg border bg-background">
            <div className="flex items-start justify-between gap-2 border-b px-3 py-2 text-sm">
              <div className="min-w-0">
                <div className="font-semibold">{pane.source}</div>
                <div className="truncate text-xs text-muted-foreground">{pane.path}</div>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <Button variant="secondary" size="icon" title="Open in editor" aria-label="Open in editor" onClick={() => onOpenFile(pane.path)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="secondary" size="icon" title="Reveal file" aria-label="Reveal file" onClick={() => onRevealDocument(pane.path)}>
                  <FolderOpen className="h-4 w-4" />
                </Button>
              </div>
            </div>
            {metadataRows.length > 0 && (
              <div className="border-b bg-muted/35 px-3 py-2 text-xs">
                <div className="mb-1 font-bold uppercase text-muted-foreground">Metadata</div>
                <div className="space-y-0.5">
                  {metadataRows.slice(0, 4).map((row) => (
                    <div key={row.key} className="grid grid-cols-[90px_minmax(0,1fr)] gap-2">
                      <span className="truncate text-muted-foreground">{row.key}</span>
                      <span className="truncate">{row.value || "(empty)"}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <CompareMarkdownPane
              assetsByPath={assetsByPath}
              documentsByPath={documentsByPath}
              onMarkdownClick={onMarkdownClick}
              onScroll={() => handleScroll(index)}
              pane={pane}
              paneRef={(element) => {
                panes.current[index] = element;
              }}
              vaultId={vaultId}
            />
          </section>
        );
      })}
      {result.missing.map((missing) => (
        <section key={missing.source} className="rounded-lg border border-dashed bg-warning p-4 text-warning-foreground">
          <div className="font-semibold">{missing.source}</div>
          <div className="text-sm">Missing sibling file: {missing.expected_name}</div>
        </section>
      ))}
    </div>
  );
}

export function CompareResultContent({
  assetsByPath,
  documentsByPath,
  onMarkdownClick,
  onOpenFile,
  onRevealDocument,
  result,
  syncScroll,
  vaultId,
}: {
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  onMarkdownClick: MarkdownClickHandler;
  onOpenFile: (path: string) => void;
  onRevealDocument: (path: string) => void;
  result: CompareResult;
  syncScroll: boolean;
  vaultId: string;
}) {
  if (result.mode === "side-by-side") {
    return (
      <CompareView
        assetsByPath={assetsByPath}
        documentsByPath={documentsByPath}
        onMarkdownClick={onMarkdownClick}
        onOpenFile={onOpenFile}
        onRevealDocument={onRevealDocument}
        result={result}
        syncScroll={syncScroll}
        vaultId={vaultId}
      />
    );
  }
  if (result.mode === "diff") {
    return (
      <div className="markdown-code-container" data-copy-surface="code" onClick={onMarkdownClick}>
        <button className="markdown-copy-button" type="button" data-markdown-copy="code" aria-label="Copy code block" title="Copy code block">
          <span className="markdown-copy-icon" aria-hidden="true" />
        </button>
        <pre className="min-h-[320px] overflow-auto rounded-lg border bg-background p-4 text-xs leading-5">
          <code>{result.content}</code>
        </pre>
      </div>
    );
  }
  return <CompareUnifiedPane content={result.content} onMarkdownClick={onMarkdownClick} />;
}
