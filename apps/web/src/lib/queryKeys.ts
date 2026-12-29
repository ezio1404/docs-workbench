// Query key factory for TanStack Query.
//
// Endpoint ownership (FE-PLAN §3 Phase 2 — keeps Query and the reader resource
// cache from drifting): when a key is added here, the matching endpoint moves
// to TanStack Query as its source of truth. Reader document body fetches are
// owned by ReaderResourceCacheProvider, which wraps Query internally as of
// FE-PLAN Phase 5; consumers must still go through the reader cache so priority
// prefetch, referrer holds, aborts, and ETag handling stay centralized.
//
// Current owner status:
// - ai.agents          → TanStack Query (FE-PLAN Phase 2 first slice)
// - ai.sessions        → TanStack Query (list query; create/run invalidates)
// - scan.result        → TanStack Query (VaultProvider fetchQuery runner)
// - search.results     → TanStack Query (SearchProvider fetchQuery runner)
// - reader.document    → ReaderResourceCacheProvider wrapper over Query
// - reader annotations/bookmarks/memory → Reader prefetch and ReaderRoute
//   loader can seed cached sidecar peeks into Query; MarksProvider /
//   AIChatProvider consume those Query keys when present, but still own
//   active sidecar hydration and revalidation.
// - everything else    → not yet migrated; listed here so the shape stays
//   stable as later slices land. `ai.session` detail reads remain imperative
//   until a later slice migrates `/api/ai/sessions/{session_id}`.

export const qk = {
  scan: {
    result: (path: string, preferAiDocs: boolean) => ["scan", path.trim(), preferAiDocs] as const,
  },
  vaults: {
    list: () => ["vaults", "list"] as const,
    detail: (vaultId: string) => ["vaults", vaultId] as const,
  },
  documents: {
    list: (vaultId: string) => ["documents", vaultId, "list"] as const,
    detail: (vaultId: string, path: string) => ["documents", vaultId, "detail", path] as const,
    byId: (documentId: string) => ["documents", "by-id", documentId] as const,
    versions: (vaultId: string, path: string) => ["documents", vaultId, "versions", path] as const,
    chunks: (vaultId: string, versionId: string) => ["documents", "chunks", versionId] as const,
  },
  boards: {
    list: (vaultId: string) => ["boards", vaultId] as const,
    versions: (vaultId: string, name: string) => ["boards", vaultId, name, "versions"] as const,
  },
  notebooks: {
    list: (vaultId: string) => ["notebooks", vaultId] as const,
  },
  indexing: {
    status: (vaultId: string) => ["indexing", vaultId, "status"] as const,
  },
  lan: {
    status: () => ["lan", "status"] as const,
    folders: () => ["lan", "folders"] as const,
  },
  reader: {
    document: (vaultId: string, path: string) => ["reader", vaultId, "document", path] as const,
    annotations: (vaultId: string, path: string) => ["reader", vaultId, "annotations", path] as const,
    bookmarks: (vaultId: string, path: string) => ["reader", vaultId, "bookmarks", path] as const,
    memory: (vaultId: string, path: string) => ["reader", vaultId, "memory", path] as const,
  },
  connections: {
    tags: (vaultId: string) => ["connections", vaultId, "tags"] as const,
    tagDocuments: (vaultId: string, tag: string) => ["connections", vaultId, "tag", tag] as const,
    facets: (vaultId: string) => ["connections", vaultId, "facets"] as const,
    facetValues: (vaultId: string, key: string) => ["connections", vaultId, "facet", key] as const,
    backlinks: (vaultId: string, path: string) => ["connections", vaultId, "backlinks", path] as const,
    links: (vaultId: string, path: string) => ["connections", vaultId, "links", path] as const,
  },
  compare: {
    selected: (vaultId: string, paths: readonly string[], opts: object) =>
      ["compare", vaultId, [...paths].sort(), opts] as const,
  },
  search: {
    results: (vaultId: string, q: string, filters: object) =>
      ["search", vaultId, q.trim().toLowerCase(), filters] as const,
  },
  ai: {
    sessions: (vaultId: string) => ["ai", vaultId, "sessions"] as const,
    session: (sessionId: string) => ["ai", "session", sessionId] as const,
    agents: () => ["ai", "agents"] as const,
  },
  jobs: {
    detail: (jobId: string) => ["jobs", jobId] as const,
  },
} as const;
