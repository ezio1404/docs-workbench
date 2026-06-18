import { ChevronDown, ChevronRight, Hash } from "lucide-react";
import { memo, useState } from "react";

import { useTagDocuments, useVaultTags } from "@/features/connections/useConnectionsData";
import type { DocumentSummary } from "@/lib/api";
import { compactCount } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export type TagsViewProps = {
  documentsByPath: Record<string, DocumentSummary>;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  selectedPath?: string;
  vaultId: string;
};

function TagDocuments({
  documentsByPath,
  onOpen,
  onPrefetch,
  selectedPath,
  tag,
  vaultId,
}: {
  documentsByPath: Record<string, DocumentSummary>;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  selectedPath?: string;
  tag: string;
  vaultId: string;
}) {
  const { data, isError, isPending } = useTagDocuments(vaultId, tag);
  if (isPending) return <div className="px-2 py-1 text-xs text-muted-foreground">Loading…</div>;
  if (isError) return <div className="px-2 py-1 text-xs text-red-600">Could not load documents.</div>;
  const paths = data?.paths || [];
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

export const TagsView = memo(function TagsView({
  documentsByPath,
  onOpen,
  onPrefetch,
  selectedPath,
  vaultId,
}: TagsViewProps) {
  const { data, isError, isPending } = useVaultTags(vaultId);
  const [openTags, setOpenTags] = useState<Record<string, boolean>>({});

  if (isPending) return <div className="text-sm text-muted-foreground">Loading tags…</div>;
  if (isError) return <div className="text-sm text-red-600">Could not load tags.</div>;
  const tags = data?.tags || [];
  if (tags.length === 0) {
    return (
      <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">
        No tags found. Add a <code>tags:</code> list to a document&apos;s frontmatter.
      </div>
    );
  }

  return (
    <div className="space-y-1">
      {tags.map(({ tag, count }) => {
        const open = openTags[tag];
        return (
          <section key={tag} className="rounded-md border bg-background">
            <button
              className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              type="button"
              onClick={() => setOpenTags((previous) => ({ ...previous, [tag]: !previous[tag] }))}
            >
              {open ? <ChevronDown className="h-3.5 w-3.5 shrink-0" /> : <ChevronRight className="h-3.5 w-3.5 shrink-0" />}
              <Hash className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 flex-1 truncate font-medium">{tag}</span>
              <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                {compactCount(count)}
              </span>
            </button>
            {open && (
              <TagDocuments
                documentsByPath={documentsByPath}
                selectedPath={selectedPath}
                tag={tag}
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
