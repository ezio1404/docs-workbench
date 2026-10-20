import { Download, FolderPlus, GitCompare, LayoutDashboard, RefreshCw, X } from "lucide-react";
import { useState } from "react";

import { CompareDesk } from "@/components/compare/CompareDesk";
import { CompareLimitInput } from "@/components/compare/CompareLimitInput";
import { CompareNotebookControls } from "@/components/compare/CompareNotebookControls";
import { CompareResultContent } from "@/components/compare/CompareResultContent";
import { downloadCompareMarkdown } from "@/components/compare/compareExport";
import { TreeItems } from "@/components/DocumentTree";
import { Button } from "@/components/ui/button";
import { useSendToBoard } from "@/features/board/citation";
import type { AssetSummary, CompareMode, CompareResult, DocumentSummary } from "@/lib/api";
import { buildTree, folderLabel, type MarkdownClickHandler } from "@/lib/workbench";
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
  selectedDocs,
  sources,
  syncScroll,
  targetName,
  documentsBySource,
  documentsByPath,
  vaultId,
  onCompare,
  onCompareLimitChange,
  onCompareModeChange,
  onSetComparePaths,
  onSameFilename,
  onCompareVersions,
  canCompareVersions,
  onSyncScrollChange,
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
  selectedDocs: DocumentSummary[];
  sources: string[];
  syncScroll: boolean;
  targetName: string;
  documentsBySource: Record<string, DocumentSummary[]>;
  documentsByPath: Record<string, DocumentSummary>;
  vaultId: string;
  onCompare: () => void;
  onCompareLimitChange: (value: number) => void;
  onCompareModeChange: (value: CompareMode) => void;
  onSetComparePaths: (paths: string[]) => void;
  onSameFilename: () => void;
  onCompareVersions: () => void;
  canCompareVersions: boolean;
  onSyncScrollChange: (value: boolean) => void;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const sendToBoard = useSendToBoard();
  const sendBasketToBoard = () => {
    const names = selectedPaths.map((path) => path.split("/").pop() ?? path);
    sendToBoard({
      citations: selectedPaths.map((path) => ({ kind: "doc", path, origin: "compare" })),
      frame: `Compare: ${names.join(" vs ")}`.slice(0, 120),
      note: `Notes: ${names.join(" vs ")}`,
    });
  };
  const [closedKeys, setClosedKeys] = useState<Record<string, boolean>>({});
  // Diff = BE-computed read-only comparison (existing). Desk = row of live
  // annotatable Reader panes over the basket paths (P-e), added alongside — not
  // replacing — the diff. ponytail: local view toggle, no URL/persist until asked.
  const [view, setView] = useState<"diff" | "desk">("diff");
  const selectedPaths = selectedDocs.map((document) => document.path);
  const selectedSet = new Set(selectedPaths);
  const atLimit = selectedPaths.length >= compareLimit;

  const addPath = (path: string) => {
    if (selectedSet.has(path)) onSetComparePaths(selectedPaths.filter((value) => value !== path));
    else onSetComparePaths([...selectedPaths, path]);
  };
  const removePath = (path: string) => onSetComparePaths(selectedPaths.filter((value) => value !== path));
  const makeBase = (path: string) => onSetComparePaths([path, ...selectedPaths.filter((value) => value !== path)]);

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold">Compare</h1>
          <p className="truncate text-sm text-muted-foreground">
            {selectedDocs.length > 0
              ? `${selectedDocs.length} file${selectedDocs.length === 1 ? "" : "s"} on the desk`
              : "Add files to line them up side by side"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex overflow-hidden rounded-md border">
            <button
              type="button"
              className={cn("h-9 px-3 text-sm", view === "diff" ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}
              onClick={() => setView("diff")}
            >
              Diff
            </button>
            <button
              type="button"
              className={cn("h-9 border-l px-3 text-sm", view === "desk" ? "bg-primary text-primary-foreground" : "bg-background hover:bg-muted")}
              onClick={() => setView("desk")}
              title="Open the basket as a row of annotatable panes"
            >
              Desk
            </button>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            Max
            <CompareLimitInput className="h-9 w-20" value={compareLimit} onCommit={onCompareLimitChange} />
          </label>
          <select
            className="h-9 rounded-md border bg-background px-3 text-sm"
            value={compareMode}
            disabled={view === "desk"}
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
          {/* Auto-fillers: prefill the basket from the base file's same-named or
              dated/versioned siblings (BE compare_siblings / version_pair). Base
              file = first basket chip, else the active reader doc. */}
          <Button variant="secondary" disabled={selectedDocs.length === 0 && !canCompareVersions} onClick={onSameFilename}>
            Compare siblings
          </Button>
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

      <div className="mb-3 rounded-lg border bg-background p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="text-xs font-semibold uppercase text-muted-foreground">
            Basket · {selectedDocs.length} of {compareLimit}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <CompareNotebookControls vaultId={vaultId} selectedPaths={selectedPaths} onSetComparePaths={onSetComparePaths} />
            <Button size="sm" variant="secondary" disabled={selectedPaths.length === 0} onClick={sendBasketToBoard} title="Send the basket to the Board as a frame of cards with a notes card">
              <LayoutDashboard className="h-4 w-4" />
              Send to board
            </Button>
            <Button size="sm" variant={pickerOpen ? "default" : "secondary"} onClick={() => setPickerOpen((open) => !open)}>
              <FolderPlus className="h-4 w-4" />
              Add files
            </Button>
          </div>
        </div>
        {selectedDocs.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {selectedDocs.map((document, index) => {
              const isBase = index === 0;
              return (
                <span
                  key={document.path}
                  className={cn(
                    "flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs",
                    isBase ? "border-primary bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                  )}
                  title={document.path}
                >
                  {isBase ? (
                    <span className="shrink-0 font-semibold uppercase tracking-wide">Base</span>
                  ) : (
                    <button
                      type="button"
                      className="shrink-0 font-semibold uppercase tracking-wide opacity-70 hover:opacity-100"
                      onClick={() => makeBase(document.path)}
                      title="Make this the base"
                    >
                      Set base
                    </button>
                  )}
                  <span className="min-w-0 truncate font-medium">{document.name}</span>
                  <span className="shrink-0 opacity-70">{folderLabel(document.source)}</span>
                  <button
                    type="button"
                    className="shrink-0 rounded-full p-0.5 hover:bg-black/10"
                    onClick={() => removePath(document.path)}
                    aria-label={`Remove ${document.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              );
            })}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No files yet — click “Add files” or use a sibling auto-filler.</p>
        )}

        {pickerOpen && (
          <div className="mt-3 max-h-72 overflow-auto rounded-md border bg-muted/20 p-2">
            {atLimit && (
              <p className="mb-1 px-1 text-xs text-muted-foreground">Basket is full ({compareLimit}); remove a file or raise Max.</p>
            )}
            {sources.map((source) => {
              const docs = documentsBySource[source] || [];
              if (docs.length === 0) return null;
              return (
                <div key={source} className="mb-1">
                  <div className="px-1.5 py-1 text-xs font-semibold uppercase text-muted-foreground">{folderLabel(source)}</div>
                  <TreeItems
                    nodes={buildTree(docs, source)}
                    trackSelection={false}
                    parentKey={`source:${source}`}
                    closedKeys={closedKeys}
                    onToggleFolder={(key) => setClosedKeys((prev) => ({ ...prev, [key]: !prev[key] }))}
                    onOpen={addPath}
                    selectedKey={selectedSet.has(source) ? source : undefined}
                  />
                </div>
              );
            })}
          </div>
        )}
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

      {view === "desk" ? (
        <CompareDesk
          paths={selectedPaths}
          vaultId={vaultId}
          assetsByPath={assetsByPath}
          documentsByPath={documentsByPath}
          onMarkdownClick={onMarkdownClick}
          syncScroll={syncScroll}
        />
      ) : result ? (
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
          {isComparing ? "Comparing files..." : readiness.label}
        </div>
      )}
    </>
  );
}
