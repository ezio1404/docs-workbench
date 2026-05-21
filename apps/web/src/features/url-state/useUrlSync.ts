import { useCallback, useEffect, useRef } from "react";

import { compactBrowserUrl, type CompactUrlBuildState } from "@/lib/urlState";

export function useUrlSync(state: CompactUrlBuildState, shouldSkipUpdate?: (nextUrl: string) => boolean) {
  const readyRef = useRef(false);

  useEffect(() => {
    if (!readyRef.current || typeof window === "undefined") return;
    const nextUrl = compactBrowserUrl(state);
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl && !shouldSkipUpdate?.(nextUrl)) {
      window.history.replaceState(null, "", nextUrl);
    }
  }, [shouldSkipUpdate, state]);

  const setReady = useCallback((value: boolean) => {
    readyRef.current = value;
  }, []);

  return { setReady };
}
