import { Download, GitCompare, RefreshCw } from "lucide-react";

import { CompareLimitInput } from "@/components/compare/CompareLimitInput";
import { CompareResultContent } from "@/components/compare/CompareResultContent";
import { downloadCompareMarkdown } from "@/components/compare/compareExport";
import { Button } from "@/components/ui/button";
import type { AssetSummary, CompareMode, CompareResult, DocumentSummary } from "@/lib/api";
import { type MarkdownClickHandler, sourceScopedLabel } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function ComparePage({
  assetsByPath,
  compareLimit,
  compareMode,
  isComparing,
  onMarkdownClick,
  onOpenFile,
  onRevealDocument,
  readiness,
  result,
  baseSource,
  selectedDocs,
  selectedFiles,
  selectedSources,
  sources,
  syncScroll,
  targetName,
  documentsBySource,
  documentsByPath,
  vaultId,
  onBaseSourceChange,
  onCompare,
  onCompareLimitChange,
  onCompareModeChange,
  onFileChange,
  onSameFilename,
  onCompareVersions,
  canCompareVersions,
  onSyncScrollChange,
  onToggleSource,
}: {
  assetsByPath: Record<string, AssetSummary>;
  compareLimit: number;
  compareMode: CompareMode;
  isComparing: boolean;
  onMarkdownClick: MarkdownClickHandler;
  onOpenFile: (path: string) => void;
  onRevealDocument: (path: string) => void;
  readiness: { ready: boolean; label: string };
  result: CompareResult | null;
  baseSource: string;
  selectedDocs: DocumentSummary[];
  selectedFiles: Record<string, string>;
  selectedSources: string[];
  sources: string[];
  syncScroll: boolean;
  targetName: string;
  documentsBySource: Record<string, DocumentSummary[]>;
  documentsByPath: Record<string, DocumentSummary>;
  vaultId: string;
  onBaseSourceChange: (source: string) => void;
  onCompare: () => void;
  onCompareLimitChange: (value: number) => void;
  onCompareModeChange: (value: CompareMode) => void;
  onFileChange: (source: string, path: string) => void;
  onSameFilename: () => void;
  onCompareVersions: () => void;
  canCompareVersions: boolean;
  onSyncScrollChange: (value: boolean) => void;
  onToggleSource: (source: string) => void;
}) {
  const orderedSources = selectedSources;
  const selectionColumnCount = Math.max(Math.min(compareLimit, 3), orderedSources.length, 1);
  const compareSourceCount = Math.max(0, selectedSources.length - (baseSource ? 1 : 0));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">Compare siblings</h1>
          <p className="truncate text-sm text-muted-foreground">
            {baseSource ? `Base: ${baseSource === "." ? "root" : baseSource} · Compare: ${compareSourceCount}` : "No base folder selected"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Folders
            <CompareLimitInput className="h-9 w-20" value={compareLimit} onCommit={onCompareLimitChange} />
          </label>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={compareMode}
            onChange={(event) => onCompareModeChange(event.target.value as CompareMode)}
          >
            <option value="side-by-side">side-by-side</option>
            <option value="headings">headings</option>
            <option value="diff">diff</option>
            <option value="tables">tables</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input checked={syncScroll} type="checkbox" onChange={(event) => onSyncScrollChange(event.target.checked)} />
            Sync scroll
          </label>
          <Button variant="secondary" disabled={!targetName || selectedSources.length === 0} onClick={onSameFilename}>
            Compare same filename
          </Button>
          {/* version_pair compares the active doc's same-folder dated/versioned
              siblings (BE H-30) — needs only the open document, not folders. */}
          <Button variant="secondary" disabled={!canCompareVersions} onClick={onCompareVersions}>
            Compare versions
          </Button>
          <Button variant="secondary" disabled={!result} onClick={() => result && downloadCompareMarkdown(result)}>
            <Download className="h-4 w-4" />
            Export MD
          </Button>
          <Button variant="secondary" disabled={!readiness.ready || isComparing} onClick={onCompare}>
            {isComparing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
            Compare
          </Button>
        </div>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-2">
        <div className="text-xs font-semibold uppercase text-muted-foreground">Base and compare folders</div>
        <div className="text-xs text-muted-foreground">
          {selectedSources.length} of {compareLimit}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap gap-1" role="group" aria-label="Compare folders">
        {sources.map((source) => {
          const selected = selectedSources.includes(source);
          const isBaseChip = selected && source === baseSource;
          const locked = !selected && selectedSources.length >= compareLimit;
          const title = isBaseChip
            ? "Re-base via another folder's Base button before removing this folder."
            : undefined;
          return (
            <button
              key={source}
              className={cn(
                "h-8 rounded-full border px-3 text-xs font-semibold text-muted-foreground hover:bg-muted hover:text-foreground",
                selected && "border-primary bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground",
                isBaseChip && "ring-2 ring-primary/40 cursor-not-allowed",
                locked && "opacity-45",
              )}
              disabled={locked}
              type="button"
              aria-pressed={selected}
              title={title}
              onClick={() => onToggleSource(source)}
            >
              {source === "." ? "root" : source}
              {isBaseChip ? " · Base" : ""}
            </button>
          );
        })}
      </div>

      <div
        className="mb-4 grid gap-3 overflow-x-auto pb-1"
        style={{ gridTemplateColumns: `repeat(${selectionColumnCount}, minmax(240px, 1fr))` }}
      >
        {orderedSources.map((source) => {
          const docs = documentsBySource[source] || [];
          const selectedPath = selectedFiles[source] || "";
          const isBase = source === baseSource;
          return (
            <section key={source} className={cn("rounded-lg border bg-background p-3", isBase && "border-primary/50")}>
              <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 truncate font-semibold text-primary">{source === "." ? "root" : source}</span>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-xs font-semibold text-muted-foreground">{docs.length} files</span>
                  <Button size="sm" variant={isBase ? "default" : "secondary"} disabled={isBase} onClick={() => onBaseSourceChange(source)}>
                    Base
                  </Button>
                </div>
              </div>
              <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">{isBase ? "Base folder" : "Compare folder"}</div>
              <select
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={selectedPath}
                onChange={(event) => onFileChange(source, event.target.value)}
              >
                {docs.map((document) => (
                  <option key={document.path} value={document.path}>
                    {sourceScopedLabel(document)}
                  </option>
                ))}
              </select>
            </section>
          );
        })}
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={cn(
            "rounded-full border px-2 py-1 font-semibold",
            readiness.ready ? "border-primary/30 bg-accent text-accent-foreground" : "border-border bg-muted text-muted-foreground",
          )}
        >
          {readiness.label}
        </span>
        {targetName && <span className="rounded-full border bg-background px-2 py-1 text-muted-foreground">{targetName}</span>}
      </div>

      {result ? (
        <CompareResultContent
          assetsByPath={assetsByPath}
          documentsByPath={documentsByPath}
          onMarkdownClick={onMarkdownClick}
          onOpenFile={onOpenFile}
          onRevealDocument={onRevealDocument}
          result={result}
          syncScroll={syncScroll}
          vaultId={vaultId}
        />
      ) : (
        <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
          {isComparing ? "Comparing sibling files..." : readiness.label}
        </div>
      )}
    </>
  );
}
