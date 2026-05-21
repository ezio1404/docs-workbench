import { useEffect, useState } from "react";

export function useThinkingClock(active: boolean) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!active) return undefined;
    setNow(Date.now());
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [active]);

  return now;
}
