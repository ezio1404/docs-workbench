import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import { CLOCK_TICK_MS, STATUS_POLL_MS } from "@/features/devices/constants";
import { getLanStatus, sendLanAction, type LanActionRequest } from "@/features/devices/lanApi";
import { getValidPaths } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

/** The status of phone access, read again every few seconds, and a way to send an action. */
export function useLanAccess() {
  const queryClient = useQueryClient();
  const status = useQuery({
    queryKey: qk.lan.status(),
    queryFn: ({ signal }) => getLanStatus({ signal }),
    refetchInterval: STATUS_POLL_MS,
  });
  const action = useMutation({
    mutationFn: sendLanAction,
    // The answer is the status after the action, so the page updates without waiting for the next read.
    onSuccess: (next) => queryClient.setQueryData(qk.lan.status(), next),
  });

  return {
    status,
    act: (body: LanActionRequest) => action.mutate(body),
    working: action.isPending,
    failure: action.error instanceof Error ? action.error.message : "",
  };
}

/** The folders that were opened on this PC, which are the ones that can be shared. */
export function useSavedFolders() {
  return useQuery({ queryKey: qk.lan.folders(), queryFn: () => getValidPaths() });
}

/** The current time, moving once a second, for countdowns. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}
