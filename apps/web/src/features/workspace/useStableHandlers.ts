import { useMemo, useRef } from "react";

// Latest-ref for a fixed set of handlers: the returned functions keep their
// identity across renders but always call the newest closure, so they can be
// passed to memo components without re-rendering them on every shell render.
// The key set must not change between renders.
export function useStableHandlers<T extends Record<string, (...args: never[]) => unknown>>(handlers: T): T {
  const ref = useRef(handlers);
  ref.current = handlers;
  return useMemo(
    () =>
      Object.fromEntries(
        Object.keys(handlers).map((key) => [key, (...args: never[]) => ref.current[key](...args)]),
      ) as T,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- stable by design
    [],
  );
}
