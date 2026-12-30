import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";

import { getActiveVaultId } from "@/features/persistence/workspaceStorage";
import { getIndexingStatus } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// Standalone operational page (BE/DB Phase 1.2): read-only Search-4 index status.
// Lives outside the workspace shell, so it reads the active vault id from storage
// rather than the workspace scan and never mounts the reader/search/compare stack.
export function IndexingRoute() {
  const [vaultId] = useState(() => getActiveVaultId());
  const query = useQuery({
    queryKey: qk.indexing.status(vaultId ?? ""),
    queryFn: ({ signal }) => getIndexingStatus(vaultId as string, { signal }),
    enabled: Boolean(vaultId),
  });

  return (
    <OpsPage title="Indexing">
      {!vaultId ? (
        <Empty>No active vault. Open a vault in the workspace first.</Empty>
      ) : query.isLoading ? (
        <Empty>Loading index status…</Empty>
      ) : query.isError ? (
        <Empty tone="error">{(query.error as Error).message}</Empty>
      ) : query.data ? (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <StatusPill
              ok={query.data.durable && !query.data.stale}
              warn={query.data.durable && query.data.stale}
            >
              {!query.data.durable ? "Not built" : query.data.stale ? "Stale" : "Healthy"}
            </StatusPill>
            <button
              type="button"
              onClick={() => void query.refetch()}
              disabled={query.isFetching}
              className="inline-flex h-7 items-center rounded-md border px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-40"
            >
              {query.isFetching ? "Refreshing…" : "Refresh"}
            </button>
          </div>
          <dl className="grid grid-cols-[10rem_1fr] gap-x-4 gap-y-2 text-sm">
            <Row label="Durable index">{query.data.durable ? "yes" : "no"}</Row>
            <Row label="Indexed documents">{query.data.indexed_count}</Row>
            <Row label="Vault documents">{query.data.document_count}</Row>
            <Row label="Stale">{query.data.stale ? "yes — a rebuild would change it" : "no"}</Row>
            <Row label="Last built">{query.data.last_built_at ?? "—"}</Row>
            <Row label="Schema version">{query.data.schema_version}</Row>
            <Row label="Fingerprint">
              <code className="break-all text-xs text-muted-foreground">{query.data.fingerprint || "—"}</code>
            </Row>
          </dl>
        </div>
      ) : null}
    </OpsPage>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </>
  );
}

function StatusPill({ ok, warn, children }: { ok: boolean; warn: boolean; children: ReactNode }) {
  const tone = ok
    ? "border-green-600/40 text-green-700 dark:text-green-400"
    : warn
      ? "border-amber-600/40 text-amber-700 dark:text-amber-400"
      : "border-border text-muted-foreground";
  return (
    <span className={`inline-flex h-7 items-center rounded-md border px-2 text-xs font-semibold ${tone}`}>
      {children}
    </span>
  );
}

// `wide` is for pages that hold a table; the default width suits a short list of facts.
export function OpsPage({ title, children, wide = false }: { title: string; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen overflow-y-auto bg-background text-foreground">
      <header className="flex items-center gap-3 border-b bg-background px-4 py-3">
        <Link to="/reader" className="text-sm text-muted-foreground hover:text-foreground">
          ← Workspace
        </Link>
        <h1 className="text-sm font-semibold">{title}</h1>
      </header>
      <main className={`mx-auto p-6 ${wide ? "max-w-5xl" : "max-w-2xl"}`}>{children}</main>
    </div>
  );
}

export function Empty({ children, tone }: { children: ReactNode; tone?: "error" }) {
  return (
    <p className={tone === "error" ? "text-sm text-red-600" : "text-sm text-muted-foreground"}>{children}</p>
  );
}
