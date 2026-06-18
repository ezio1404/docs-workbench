import { Hash, Link2, Unlink } from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";

import { EmptyState } from "@/components/EmptyState";
import { DocumentHoverPreview } from "@/features/connections/DocumentHoverPreview";
import { useDocumentConnections, useSharedTagConnections } from "@/features/connections/useConnectionsData";
import type { DocumentSummary } from "@/lib/api";
import { compactCount } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export type ConnectionsPanelProps = {
  activeDocumentSummary?: DocumentSummary;
  activePath?: string;
  documentsByPath: Record<string, DocumentSummary>;
  documentTags: string[];
  // A tag chip click in "About this doc" sets this so its edge auto-expands and
  // scrolls into view; the nonce lets the same tag re-focus on a repeat click.
  focusTag?: { tag: string; nonce: number } | null;
  linkable: boolean;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  vaultId: string;
};

function DocumentLinkButton({
  documentsByPath,
  onOpen,
  onPrefetch,
  path,
  vaultId,
}: {
  documentsByPath: Record<string, DocumentSummary>;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  path: string;
  vaultId: string;
}) {
  const name = documentsByPath[path]?.name || path.split("/").pop() || path;
  return (
    <DocumentHoverPreview path={path} vaultId={vaultId} onPrefetch={onPrefetch}>
      <button
        className="w-full min-w-0 rounded-md border bg-background p-2 text-left text-sm hover:bg-muted"
        title={path}
        type="button"
        onClick={() => onOpen(path)}
      >
        <div className="flex items-center gap-1.5">
          <Link2 className="h-3.5 w-3.5 shrink-0 text-primary" />
          <span className="min-w-0 truncate font-medium">{name}</span>
        </div>
        <div className="truncate text-xs text-muted-foreground">{path}</div>
      </button>
    </DocumentHoverPreview>
  );
}

function SharedTagsSection({
  documentTags,
  documentsByPath,
  focusTag,
  onOpen,
  onPrefetch,
  path,
  vaultId,
}: {
  documentTags: string[];
  documentsByPath: Record<string, DocumentSummary>;
  focusTag?: { tag: string; nonce: number } | null;
  onOpen: (path: string) => void;
  onPrefetch?: (path: string) => void;
  path: string;
  vaultId: string;
}) {
  const { connections, isError, isPending } = useSharedTagConnections(vaultId, path, documentTags);
  const [openTags, setOpenTags] = useState<Record<string, boolean>>({});
  const rowsRef = useRef<Record<string, HTMLElement | null>>({});
  const scrolledNonceRef = useRef<number | null>(null);

  // A chip click in the About panel expands that tag's edge and scrolls to it.
  // Re-runs when `connections` resolve so a click on a cold cache still scrolls
  // once the row exists; the nonce guard keeps it to one scroll per click.
  useEffect(() => {
    if (!focusTag) return;
    const key = focusTag.tag.toLowerCase();
    setOpenTags((previous) => (previous[key] ? previous : { ...previous, [key]: true }));
    if (scrolledNonceRef.current === focusTag.nonce) return;
    const row = rowsRef.current[key];
    if (row) {
      row.scrollIntoView({ behavior: "smooth", block: "nearest" });
      scrolledNonceRef.current = focusTag.nonce;
    }
  }, [connections, focusTag]);

  if (documentTags.length === 0) return null;

  return (
    <section>
      <SectionHeading count={connections.length}>Shared tags</SectionHeading>
      {isPending ? (
        <div className="text-sm text-muted-foreground">Loading tag connections…</div>
      ) : isError ? (
        <div className="text-sm text-red-600">Could not load tag connections.</div>
      ) : connections.length === 0 ? (
        <div className="text-sm text-muted-foreground">No other documents share this document&apos;s tags.</div>
      ) : (
        <div className="space-y-1.5">
          {connections.map(({ paths, tag }) => {
            const key = tag.toLowerCase();
            const open = openTags[key];
            return (
              <div
                key={key}
                ref={(node) => {
                  rowsRef.current[key] = node;
                }}
                className="rounded-md border bg-background"
              >
                <button
                  className="flex w-full min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
                  type="button"
                  aria-expanded={Boolean(open)}
                  onClick={() => setOpenTags((previous) => ({ ...previous, [key]: !previous[key] }))}
                >
                  <Hash className="h-3.5 w-3.5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate font-medium">{tag}</span>
                  <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">
                    {compactCount(paths.length)} other{paths.length === 1 ? "" : "s"}
                  </span>
                </button>
                {open && (
                  <div className="space-y-1.5 p-2 pt-0">
                    {paths.map((docPath) => (
                      <DocumentLinkButton
                        key={docPath}
                        documentsByPath={documentsByPath}
                        path={docPath}
                        vaultId={vaultId}
                        onOpen={onOpen}
                        onPrefetch={onPrefetch}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function SectionHeading({ children, count }: { children: string; count: number }) {
  return (
    <div className="mb-2 flex items-center justify-between text-xs font-semibold uppercase text-muted-foreground">
      <span>{children}</span>
      <span>{count}</span>
    </div>
  );
}

export const ConnectionsPanel = memo(function ConnectionsPanel({
  activeDocumentSummary,
  activePath,
  documentsByPath,
  documentTags,
  focusTag,
  linkable,
  onOpen,
  onPrefetch,
  vaultId,
}: ConnectionsPanelProps) {
  const path = activePath || null;
  const { backlinks, links } = useDocumentConnections(vaultId, path, linkable);

  if (!path) {
    return (
      <EmptyState
        icon={Link2}
        title="No document open"
        hint="Open a document to see its backlinks and outgoing links."
      />
    );
  }

  const backlinkPaths = backlinks.data?.backlinks || [];
  const outgoing = links.data?.links || [];
  const resolved = outgoing.filter((link) => link.resolved);
  const unresolved = outgoing.filter((link) => !link.resolved);
  const loadError = backlinks.isError || links.isError;

  return (
    <div className="space-y-4">
      {loadError && (
        <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          Could not load connections for {activeDocumentSummary?.name || path}.
        </div>
      )}
      <section>
        <SectionHeading count={backlinkPaths.length}>Backlinks</SectionHeading>
        {backlinks.isPending ? (
          <div className="text-sm text-muted-foreground">Loading backlinks…</div>
        ) : backlinkPaths.length === 0 ? (
          <div className="text-sm text-muted-foreground">No documents link here.</div>
        ) : (
          <div className="space-y-1.5">
            {backlinkPaths.map((backlinkPath) => (
              <DocumentLinkButton
                key={backlinkPath}
                documentsByPath={documentsByPath}
                path={backlinkPath}
                vaultId={vaultId}
                onOpen={onOpen}
                onPrefetch={onPrefetch}
              />
            ))}
          </div>
        )}
      </section>
      <section>
        <SectionHeading count={outgoing.length}>Outgoing links</SectionHeading>
        {!linkable ? (
          <div className="text-sm text-muted-foreground">View-only files have no outgoing wiki-links.</div>
        ) : links.isPending ? (
          <div className="text-sm text-muted-foreground">Loading links…</div>
        ) : outgoing.length === 0 ? (
          <div className="text-sm text-muted-foreground">No outgoing wiki-links in this document.</div>
        ) : (
          <div className="space-y-1.5">
            {resolved.map((link) => (
              <DocumentLinkButton
                key={`resolved:${link.link}`}
                documentsByPath={documentsByPath}
                path={link.resolved as string}
                vaultId={vaultId}
                onOpen={onOpen}
                onPrefetch={onPrefetch}
              />
            ))}
            {unresolved.map((link) => (
              <div
                key={`unresolved:${link.link}`}
                className={cn("flex items-center gap-1.5 rounded-md border border-dashed bg-muted/40 p-2 text-sm text-muted-foreground")}
                title={`[[${link.link}]] does not resolve to a document`}
              >
                <Unlink className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 truncate">[[{link.link}]]</span>
                <span className="ml-auto shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase">Unresolved</span>
              </div>
            ))}
          </div>
        )}
      </section>
      <SharedTagsSection
        documentTags={documentTags}
        documentsByPath={documentsByPath}
        focusTag={focusTag}
        path={path}
        vaultId={vaultId}
        onOpen={onOpen}
        onPrefetch={onPrefetch}
      />
    </div>
  );
});
