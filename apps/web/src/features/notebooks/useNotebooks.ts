import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { listNotebooks, type Notebook } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

const NOTEBOOKS_STALE_TIME_MS = 30 * 1000;

// P-g Notebook (D12) — the shared list every scope picker (Search · Compare ·
// Ask) reads. Mutating callers create/update/delete via lib/api then call
// `invalidate()` so all pickers refresh from one cache entry.
export function useNotebooks(vaultId: string | null | undefined) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: qk.notebooks.list(vaultId || ""),
    queryFn: () => listNotebooks(vaultId!),
    enabled: Boolean(vaultId),
    staleTime: NOTEBOOKS_STALE_TIME_MS,
  });
  const invalidate = useCallback(
    () => queryClient.invalidateQueries({ queryKey: qk.notebooks.list(vaultId || "") }),
    [queryClient, vaultId],
  );
  const notebooks: Notebook[] = query.data?.notebooks ?? [];
  return { notebooks, invalidate };
}
