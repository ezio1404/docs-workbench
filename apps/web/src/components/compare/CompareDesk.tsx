import { useRef } from "react";

import { ComparePane } from "@/components/compare/ComparePane";
import type { AssetSummary, DocumentSummary } from "@/lib/api";
import { equalColumns, type MarkdownClickHandler } from "@/lib/workbench";

// Study-desk view (P-e): a row of independent annotatable Reader panes, one per
// basket path (first = Base). Reuses the ratio-based scroll-sync from
// CompareResultContent. ponytail: N panes = N MarksProviders + N sets of Reader
// window listeners; fine for the 2–12 basket cap, revisit only if a huge desk drags.
export function CompareDesk({
  paths,
  vaultId,
  assetsByPath,
  documentsByPath,
  onMarkdownClick,
  syncScroll,
}: {
  paths: string[];
  vaultId: string;
  assetsByPath: Record<string, AssetSummary>;
  documentsByPath: Record<string, DocumentSummary>;
  onMarkdownClick: MarkdownClickHandler;
  syncScroll: boolean;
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

  if (paths.length === 0) {
    return (
      <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
        Add files to the basket, then open them here as annotatable panes.
      </div>
    );
  }

  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: equalColumns(paths.length) }}>
      {paths.map((path, index) => (
        <ComparePane
          key={path}
          path={path}
          isBase={index === 0}
          vaultId={vaultId}
          assetsByPath={assetsByPath}
          documentsByPath={documentsByPath}
          onMarkdownClick={onMarkdownClick}
          onScroll={() => handleScroll(index)}
          scrollRef={(element) => {
            panes.current[index] = element;
          }}
        />
      ))}
    </div>
  );
}
