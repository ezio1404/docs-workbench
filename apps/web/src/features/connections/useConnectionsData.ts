import { useQueries, useQuery } from "@tanstack/react-query";

import { getBacklinks, getDocumentLinks, getFacets, getFacetValues, getTagDocuments, getTags } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

// Connections (backlinks, links, tags, facets) only change when files change, so
// they never go stale on a timer: they are fetched once per key and refreshed by
// invalidating the `connections` prefix when the vault fingerprint watch detects an
// actual file change (see VaultProvider). This removes the per-doc-switch refetch of
// the (formerly slow) backlinks endpoint.
const CONNECTIONS_STALE_MS = Number.POSITIVE_INFINITY;

// Phase 5 — a tag is also a hyperedge: every other document carrying the same
// tag is a `shared_tag` connection. One edge per tag the active doc owns.
export type SharedTagConnection = { tag: string; paths: string[] };

export function useSharedTagConnections(vaultId: string, path: string | null, tags: string[]) {
  const results = useQueries({
    queries: tags.map((tag) => ({
      queryKey: qk.connections.tagDocuments(vaultId, tag),
      queryFn: ({ signal }: { signal: AbortSignal }) => getTagDocuments(vaultId, tag, { signal }),
      enabled: Boolean(vaultId && tag),
      staleTime: CONNECTIONS_STALE_MS,
    })),
  });
  const isPending = results.some((result) => result.isPending);
  const isError = results.some((result) => result.isError);
  // Drop self so each edge counts "N *other* docs tagged #x"; keep only tags
  // that actually reach another doc.
  const connections: SharedTagConnection[] = tags
    .map((tag, index) => ({
      tag,
      paths: (results[index]?.data?.paths || []).filter((docPath) => docPath !== path),
    }))
    .filter((connection) => connection.paths.length > 0);
  return { connections, isPending, isError };
}

export function useVaultTags(vaultId: string) {
  return useQuery({
    queryKey: qk.connections.tags(vaultId),
    queryFn: ({ signal }) => getTags(vaultId, { signal }),
    enabled: Boolean(vaultId),
    staleTime: CONNECTIONS_STALE_MS,
  });
}

export function useTagDocuments(vaultId: string, tag: string | null) {
  return useQuery({
    queryKey: qk.connections.tagDocuments(vaultId, tag || ""),
    queryFn: ({ signal }) => getTagDocuments(vaultId, tag as string, { signal }),
    enabled: Boolean(vaultId && tag),
    staleTime: CONNECTIONS_STALE_MS,
  });
}

// Phase 6 — faceted filtering over any key. The facet list is drawn from the
// merged metadata bag, so any new vault key becomes a facet with zero per-key
// code; values are loaded lazily when a facet is expanded.
export function useVaultFacets(vaultId: string) {
  return useQuery({
    queryKey: qk.connections.facets(vaultId),
    queryFn: ({ signal }) => getFacets(vaultId, { signal }),
    enabled: Boolean(vaultId),
    staleTime: CONNECTIONS_STALE_MS,
  });
}

export function useFacetValues(vaultId: string, key: string | null) {
  return useQuery({
    queryKey: qk.connections.facetValues(vaultId, key || ""),
    queryFn: ({ signal }) => getFacetValues(vaultId, key as string, { signal }),
    enabled: Boolean(vaultId && key),
    staleTime: CONNECTIONS_STALE_MS,
  });
}

export function useDocumentConnections(vaultId: string, path: string | null, linkable: boolean) {
  const backlinks = useQuery({
    queryKey: qk.connections.backlinks(vaultId, path || ""),
    queryFn: ({ signal }) => getBacklinks(vaultId, path as string, { signal }),
    enabled: Boolean(vaultId && path),
    staleTime: CONNECTIONS_STALE_MS,
  });
  const links = useQuery({
    queryKey: qk.connections.links(vaultId, path || ""),
    queryFn: ({ signal }) => getDocumentLinks(vaultId, path as string, { signal }),
    enabled: Boolean(vaultId && path && linkable),
    staleTime: CONNECTIONS_STALE_MS,
  });
  return { backlinks, links };
}
