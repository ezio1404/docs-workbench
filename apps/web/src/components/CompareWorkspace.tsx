import { Download, FolderOpen, GitCompare, Pencil, RefreshCw } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AssetSummary, CompareMode, CompareResult, DocumentSummary } from "@/lib/api";
import { type MarkdownRenderContext, renderMarkdown } from "@/lib/markdown";
import {
  equalColumns,
  type MarkdownClickHandler,
  normalizeCompareLimit,
  parseFrontmatterRows,
  sourceScopedLabel,
} from "@/lib/workbench";
import { cn } from "@/lib/utils";

function markdownCell(value: string) {
  return value.replace(/\|/g, "\\|").replace(/\n/g, " ").trim();
}

function slugFileName(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "compare-export";
}

function sectionMap(content: string) {
  const lines = content.split("\n");
  const sections = new Map<string, string>();
  let current = "(intro)";
  let body: string[] = [];
  const flush = () => {
    const value = body.join("\n").trim();
    if (value || !sections.has(current)) sections.set(current, value);
  };
  lines.forEach((line) => {
    const heading = /^(#{1,6})\s+(.+?)\s*$/.exec(line);
    if (heading) {
      flush();
      current = heading[2].trim();
      body = [line];
      return;
    }
    body.push(line);
  });
  flush();
  return sections;
}

function changedSections(panes: CompareResult["panes"]) {
  if (panes.length < 2) return [];
  const allTitles = new Set<string>();
  const byPane = panes.map((pane) => {
    const sections = sectionMap(pane.content);
    sections.forEach((_value, title) => allTitles.add(title));
    return sections;
  });
  return [...allTitles]
    .filter((title) => {
      const values = byPane.map((sections) => sections.get(title) || "");
      return new Set(values).size > 1;
    })
    .sort((a, b) => a.localeCompare(b));
}

function compareExportMarkdown(result: CompareResult) {
  const base = result.panes.find((pane) => pane.path === result.base_path) || result.panes[0];
  const changed = changedSections(result.panes);
  const lines = [
    `# Compare Export: ${result.name}`,
    "",
    "## Summary",
    "",
    `- Mode: ${result.mode}`,
    `- Base folder: ${base?.source || "(unknown)"}`,
    `- Base file: ${result.base_path}`,
    `- Compared folders: ${result.panes.map((pane) => pane.source).join(", ")}`,
    `- Missing files: ${result.missing.length}`,
    `- Changed sections: ${changed.length}`,
    "",
    "## Selected Files",
    "",
    "| Role | Folder | Path | Headings | Metadata Fields |",
    "|---|---|---|---:|---:|",
    ...result.panes.map((pane) => {
      const role = pane.path === result.base_path ? "Base" : "Compare";
      return `| ${role} | ${markdownCell(pane.source)} | ${markdownCell(pane.path)} | ${pane.headings.length} | ${parseFrontmatterRows(pane.frontmatter || "").length} |`;
    }),
    "",
  ];

  if (result.missing.length > 0) {
    lines.push("## Missing Files", "", "| Folder | Expected File |", "|---|---|");
    result.missing.forEach((missing) => lines.push(`| ${markdownCell(missing.source)} | ${markdownCell(missing.expected_name)} |`));
    lines.push("");
  }

  lines.push("## Changed Sections", "");
  if (changed.length > 0) {
    changed.forEach((title) => lines.push(`- ${title}`));
  } else {
    lines.push("No changed Markdown sections detected from heading boundaries.");
  }
  lines.push("");

  lines.push("## Metadata", "");
  result.panes.forEach((pane) => {
    lines.push(`### ${pane.source}: ${pane.path}`, "");
    const rows = parseFrontmatterRows(pane.frontmatter || "");
    if (rows.length === 0) {
      lines.push("No frontmatter metadata.", "");
      return;
    }
    lines.push("| Key | Value |", "|---|---|");
    rows.forEach((row) => lines.push(`| ${markdownCell(row.key)} | ${markdownCell(row.value)} |`));
    lines.push("");
  });

  if (result.mode === "diff" && result.content.trim()) {
    lines.push("## Diff", "", "```diff", result.content.trim(), "```", "");
  }

  lines.push("## Source Paths", "");
  result.panes.forEach((pane) => lines.push(`- ${pane.source}: ${pane.path}`));
  return `${lines.join("\n").trim()}\n`;
}

// Buffers the limit value locally while the user is typing so partial input
// (empty field, mid-edit zero) does not immediately clamp to 2 and slice the
// selection. Commits only on blur or Enter; invalid input snaps back to the
// last committed value.
function CompareLimitInput({
  className,
  value,
  onCommit,
}: {
  className?: string;
  value: number;
  onCommit: (next: number) => void;
}) {
  const [raw, setRaw] = useState(() => String(value));

  useEffect(() => {
    setRaw(String(value));
  }, [value]);

  const commit = () => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed)) {
      const normalized = normalizeCompareLimit(parsed);
      if (normalized !== value) {
        onCommit(normalized);
      }
      setRaw(String(normalized));
      return;
    }
    setRaw(String(value));
  };

  return (
    <Input
      className={className}
      min={2}
      max={12}
      type="number"
      value={raw}
      onChange={(event) => setRaw(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          commit();
          (event.currentTarget as HTMLInputElement).blur();
        }
      }}
    />
  );
}

function downloadCompareMarkdown(result: CompareResult) {
  const blob = new Blob([compareExportMarkdown(result)], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${slugFileName(result.name)}-compare.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}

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

  return (
    <div
      ref={paneRef}
      className="markdown-body h-[calc(100vh-220px)] overflow-auto p-4"
      onClick={onMarkdownClick}
      onScroll={onScroll}
      dangerouslySetInnerHTML={{ __html: renderedMarkdown }}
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
    <div
      className="grid h-full gap-3"
      style={{ gridTemplateColumns: equalColumns(result.panes.length) }}
    >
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

function CompareResultContent({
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
  return (
    <article
      className="markdown-body rounded-lg border bg-background p-6"
      onClick={onMarkdownClick}
      dangerouslySetInnerHTML={{ __html: renderMarkdown(result.content) }}
    />
  );
}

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
