import { useEffect, useState } from "react";

/**
 * True only once `value` has stayed true for `delayMs`; false as soon as it is
 * false. Used to hold back a loading state that would otherwise flash for
 * operations that usually finish first.
 */
export function useDelayedFlag(value: boolean, delayMs: number) {
  const [elapsed, setElapsed] = useState(false);

  useEffect(() => {
    if (!value) {
      setElapsed(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setElapsed(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs, value]);

  return value && elapsed;
}
