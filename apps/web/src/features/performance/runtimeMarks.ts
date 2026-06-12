export function markRuntimeMetric(name: string) {
  if (typeof performance === "undefined" || typeof performance.mark !== "function") return;
  performance.mark(name);
}

export function measureRuntimeMetric(name: string, startMark: string, endMark: string) {
  if (typeof performance === "undefined" || typeof performance.measure !== "function") return;
  try {
    performance.measure(name, startMark, endMark);
  } catch {
    // Missing marks should not affect user-facing behavior.
  }
}
