import type { QueryClient, QueryKey } from "@tanstack/react-query";

import { getReaderResourceCache } from "@/features/reader-cache/readerResourceCacheSingleton";
import { qk } from "@/lib/queryKeys";
import type { RouterContext } from "@/routes/router";
import type { CompactRouteSearch } from "@/routes/searchValidators";

type SidecarCacheLookup<T> = { hit: true; value: T } | { hit: false };

function firstString(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function readerDocumentPath(search: CompactRouteSearch) {
  return (firstString(search.d) || firstString(search.doc) || "").trim();
}

export function readerRouteLoaderDeps({ search }: { search: CompactRouteSearch }) {
  return { path: readerDocumentPath(search) };
}

async function ensureCachedSidecarQuery<T>({
  label,
  lookup,
  queryClient,
  queryKey,
}: {
  label: string;
  lookup: SidecarCacheLookup<T>;
  queryClient: QueryClient;
  queryKey: QueryKey;
}) {
  if (!lookup.hit) return null;
  await queryClient.ensureQueryData({
    queryKey,
    queryFn: () => lookup.value,
    staleTime: 30_000,
  });
  return label;
}

export async function readerRouteLoader({
  context,
  deps,
}: {
  context: RouterContext;
  deps: ReturnType<typeof readerRouteLoaderDeps>;
}) {
  const vaultId = context.getActiveVaultId();
  const path = deps.path;
  if (!vaultId || !path) return { path, seededSidecars: [], vaultId };

  const readerCache = getReaderResourceCache(context.queryClient);
  const marks = readerCache.getMarks(vaultId, path);
  const memory = readerCache.getMemory(vaultId, path);
  const seededSidecars = await Promise.all([
    ensureCachedSidecarQuery({
      label: "annotations",
      lookup: marks.annotations,
      queryClient: context.queryClient,
      queryKey: qk.reader.annotations(vaultId, path),
    }),
    ensureCachedSidecarQuery({
      label: "bookmarks",
      lookup: marks.bookmarks,
      queryClient: context.queryClient,
      queryKey: qk.reader.bookmarks(vaultId, path),
    }),
    ensureCachedSidecarQuery({
      label: "memory",
      lookup: memory,
      queryClient: context.queryClient,
      queryKey: qk.reader.memory(vaultId, path),
    }),
  ]);

  return {
    path,
    seededSidecars: seededSidecars.filter((label): label is string => Boolean(label)),
    vaultId,
  };
}
