import { useEffect, useRef, type MutableRefObject } from "react";

import { getVaultFingerprint, type VaultFingerprintResult } from "@/lib/api";

const POLL_INTERVAL_MS = 15000;

type FingerprintChangeResult = {
  count: number;
  paths: string[];
};

function fingerprintChanges(
  previous: VaultFingerprintResult | null,
  next: VaultFingerprintResult | null,
): FingerprintChangeResult {
  if (!previous || !next || previous.fingerprint === next.fingerprint) return { count: 0, paths: [] };
  const previousFiles = new Map(previous.files.map((file) => [file.path, file]));
  const nextFiles = new Map(next.files.map((file) => [file.path, file]));
  const paths = new Set([...previousFiles.keys(), ...nextFiles.keys()]);
  const changedPaths: string[] = [];
  paths.forEach((path) => {
    const before = previousFiles.get(path);
    const after = nextFiles.get(path);
    if (!before || !after || before.mtime_ns !== after.mtime_ns || before.size !== after.size) {
      changedPaths.push(path);
    }
  });
  changedPaths.sort((a, b) => a.localeCompare(b));
  return { count: changedPaths.length, paths: changedPaths };
}

export function useVaultFingerprintWatch({
  vaultId,
  enabled,
  fingerprintRef,
  onChanged,
}: {
  vaultId: string;
  enabled: boolean;
  fingerprintRef: MutableRefObject<VaultFingerprintResult | null>;
  onChanged: (result: { count: number; paths: string[] | null }) => void;
}) {
  const onChangedRef = useRef(onChanged);
  onChangedRef.current = onChanged;

  useEffect(() => {
    if (!enabled || !vaultId) return undefined;
    let cancelled = false;
    const check = async () => {
      try {
        const next = await getVaultFingerprint(vaultId);
        if (cancelled) return;
        if (!fingerprintRef.current) {
          fingerprintRef.current = next;
          onChangedRef.current({ count: 0, paths: [] });
          return;
        }
        const changed = fingerprintChanges(fingerprintRef.current, next);
        onChangedRef.current(changed.count > 0 ? changed : { count: 0, paths: [] });
      } catch {
        if (!cancelled) onChangedRef.current({ count: 0, paths: null });
      }
    };
    void check();
    const interval = window.setInterval(() => void check(), POLL_INTERVAL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [vaultId, enabled, fingerprintRef]);
}
