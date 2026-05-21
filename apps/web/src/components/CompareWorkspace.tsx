import { Download, GitCompare, RefreshCw } from "lucide-react";

import { CompareLimitInput } from "@/components/compare/CompareLimitInput";
import { downloadCompareMarkdown } from "@/components/compare/compareExport";
import { Button } from "@/components/ui/button";
import type { CompareMode, CompareResult, DocumentSummary } from "@/lib/api";
import { cn } from "@/lib/utils";

export function ComparePanel({
  compareLimit,
  compareMode,
  isComparing,
  readiness,
  result,
  baseSource,
  selectedDocs,
  syncScroll,
  onCompare,
  onCompareLimitChange,
  onCompareModeChange,
  onSameFilename,
  onSyncScrollChange,
}: {
  compareLimit: number;
  compareMode: CompareMode;
  isComparing: boolean;
  readiness: { ready: boolean; label: string };
  result: CompareResult | null;
  baseSource: string;
  selectedDocs: DocumentSummary[];
  syncScroll: boolean;
  onCompare: () => void;
  onCompareLimitChange: (value: number) => void;
  onCompareModeChange: (value: CompareMode) => void;
  onSameFilename: () => void;
  onSyncScrollChange: (value: boolean) => void;
}) {
  return (
    <div className="space-y-5">
      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Selection</h2>
        {selectedDocs.length > 0 ? (
          <div className="space-y-2">
            {selectedDocs.map((document) => (
              <div key={document.path} className="space-y-1 rounded-md border bg-background p-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <div className="truncate font-medium">{document.source === "." ? "root" : document.source}</div>
                  <div className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">
                    {document.source === baseSource ? "Base" : "Compare"}
                  </div>
                </div>
                <div className="truncate text-xs text-muted-foreground">{document.path}</div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No folders selected.</p>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Options</h2>
        <div className="space-y-3 rounded-md border bg-background p-3">
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-muted-foreground">Total folders</span>
            <CompareLimitInput value={compareLimit} onCommit={onCompareLimitChange} />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-semibold uppercase text-muted-foreground">Mode</span>
            <select
              className="h-9 w-full rounded-md border bg-background px-3 text-sm"
              value={compareMode}
              onChange={(event) => onCompareModeChange(event.target.value as CompareMode)}
            >
              <option value="side-by-side">side-by-side</option>
              <option value="headings">headings</option>
              <option value="diff">diff</option>
              <option value="tables">tables</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input checked={syncScroll} type="checkbox" onChange={(event) => onSyncScrollChange(event.target.checked)} />
            Sync scroll
          </label>
          <Button className="w-full" variant="secondary" disabled={selectedDocs.length === 0} onClick={onSameFilename}>
            Compare same filename
          </Button>
          <Button className="w-full" variant="secondary" disabled={!readiness.ready || isComparing} onClick={onCompare}>
            {isComparing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <GitCompare className="h-4 w-4" />}
            Compare selected
          </Button>
          <Button className="w-full" variant="secondary" disabled={!result} onClick={() => result && downloadCompareMarkdown(result)}>
            <Download className="h-4 w-4" />
            Export Markdown
          </Button>
          <div
            className={cn(
              "rounded-md border px-2 py-1 text-xs font-semibold",
              readiness.ready ? "border-primary/30 bg-accent text-accent-foreground" : "bg-muted text-muted-foreground",
            )}
          >
            {readiness.label}
          </div>
        </div>
      </section>

      <section>
        <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Result</h2>
        {result ? (
          <div className="space-y-2 text-sm">
            <div className="rounded-md bg-muted px-2 py-1">
              {result.panes.length} folders compared
            </div>
            <div className="rounded-md bg-muted px-2 py-1">{result.mode}</div>
            <div className="truncate text-muted-foreground">{result.name}</div>
            {result.missing.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase text-muted-foreground">Missing</div>
                {result.missing.map((missing) => (
                  <div key={missing.source} className="rounded-md border border-dashed bg-warning px-2 py-1 text-warning-foreground">
                    <div className="font-medium">{missing.source}</div>
                    <div className="text-xs">{missing.expected_name}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No comparison run yet.</p>
        )}
      </section>
    </div>
  );
}
