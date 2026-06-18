import { ChevronDown, ChevronRight, Tag } from "lucide-react";
import { memo, useState } from "react";

import { useFacetValues, useVaultFacets } from "@/features/connections/useConnectionsData";
import { SourceBadge } from "@/components/reader/ReaderAboutPanel";
import type { DocumentSummary } from "@/lib/api";
import { compactCount } from "@/lib/workbench";
import { cn } from "@/lib/utils";

// Phase 6 — faceted filtering over any key (ADR-009). The facet list is the
// merged metadata bag's key space, so any new vault key appears here with zero
// per-key code. Three levels: key → value → the documents carrying that value.

export type FacetsViewProps = {
  documentsByPath: Record<string, DocumentSummary>;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  selectedPath?: string;
  vaultId: string;
};

function FacetDocuments({
  documentsByPath,
  onOpen,
  onPrefetch,
  paths,
  selectedPath,
}: {
  documentsByPath: Record<string, DocumentSummary>;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  paths: string[];
  selectedPath?: string;
}) {
  if (paths.length === 0) return <div className="px-2 py-1 text-xs text-muted-foreground">No documents.</div>;
  return (
    <div className="space-y-0.5 pb-1 pl-6 pr-1">
      {paths.map((path) => {
        const name = documentsByPath[path]?.name || path.split("/").pop() || path;
        return (
          <button
            key={path}
            className={cn(
              "block w-full min-w-0 truncate rounded px-2 py-1 text-left text-sm text-muted-foreground hover:bg-muted hover:text-foreground",
              selectedPath === path && "bg-accent text-accent-foreground",
            )}
            title={path}
            type="button"
            onClick={() => onOpen(path)}
            onFocus={() => onPrefetch?.(path)}
            onMouseEnter={() => onPrefetch?.(path)}
          >
            {name}
          </button>
        );
      })}
    </div>
  );
}

function FacetValues({
  documentsByPath,
  facetKey,
  onOpen,
  onPrefetch,
  selectedPath,
  vaultId,
}: {
  documentsByPath: Record<string, DocumentSummary>;
  facetKey: string;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  selectedPath?: string;
  vaultId: string;
}) {
  const { data, isError, isPending } = useFacetValues(vaultId, facetKey);
  const [openValues, setOpenValues] = useState<Record<string, boolean>>({});

  if (isPending) return <div className="px-2 py-1 text-xs text-muted-foreground">Loading…</div>;
  if (isError) return <div className="px-2 py-1 text-xs text-red-600">Could not load values.</div>;
  const values = data?.values || [];
  if (values.length === 0) return <div className="px-2 py-1 text-xs text-muted-foreground">No values.</div>;

  return (
    <div className="space-y-0.5 pb-1 pl-4 pr-1">
      {values.map(({ value, count, sources, paths }) => {
        const open = openValues[value];
        return (
          <div key={value} className="rounded-md">
            <button
              className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-left text-sm hover:bg-muted"
              type="button"
              onClick={() => setOpenValues((previous) => ({ ...previous, [value]: !previous[value] }))}
            >
              {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              <span className="min-w-0 flex-1 truncate">{value}</span>
              {(sources || []).map((source) => (
                <SourceBadge key={source} source={source} />
              ))}
              <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                {compactCount(count)}
              </span>
            </button>
            {open && (
              <FacetDocuments
                documentsByPath={documentsByPath}
                paths={paths || []}
                selectedPath={selectedPath}
                onOpen={onOpen}
                onPrefetch={onPrefetch}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export const FacetsView = memo(function FacetsView({
  documentsByPath,
  onOpen,
  onPrefetch,
  selectedPath,
  vaultId,
}: FacetsViewProps) {
  const { data, isError, isPending } = useVaultFacets(vaultId);
  const [openFacets, setOpenFacets] = useState<Record<string, boolean>>({});

  if (isPending) return <div className="text-sm text-muted-foreground">Loading facets…</div>;
  if (isError) return <div className="text-sm text-red-600">Could not load facets.</div>;
  const facets = data?.facets || [];
  if (facets.length === 0) {
    return (
      <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">
        No metadata keys found. Add frontmatter, a <code>metadata.md</code> sidecar, or a dated folder name.
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {facets.map(({ key, count }) => {
        const open = openFacets[key];
        return (
          <section key={key} className="rounded-md border bg-background">
            <button
              className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              type="button"
              onClick={() => setOpenFacets((previous) => ({ ...previous, [key]: !previous[key] }))}
            >
              {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              <Tag className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">{key}</span>
              <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                {compactCount(count)}
              </span>
            </button>
            {open && (
              <FacetValues
                documentsByPath={documentsByPath}
                facetKey={key}
                selectedPath={selectedPath}
                vaultId={vaultId}
                onOpen={onOpen}
                onPrefetch={onPrefetch}
              />
            )}
          </section>
        );
      })}
    </div>
  );
});
