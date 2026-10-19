import { useQueryClient } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";

import { scan, type PathEntry, type ScanResult, type VaultFingerprintResult } from "@/lib/api";
import { qk } from "@/lib/queryKeys";
import type { ScanStatus } from "@/lib/workbench";
import { useVaultFingerprintWatch } from "@/features/vault/useVaultFingerprintWatch";

const SCAN_RESULT_STALE_TIME_MS = 30 * 1000;

export type ScanRunRequest = {
  path: string;
  preferAiDocs: boolean;
  fresh?: boolean;
};

type VaultState = {
  pathInput: string;
  preferAiDocs: boolean;
  scanStatus: ScanStatus;
  scanResult: ScanResult | null;
  vaultId: string;
  validPaths: PathEntry[];
  openingFolderPath: string;
  openingFilePath: string;
  pickingFolder: boolean;
  watchRefresh: boolean;
  changedFileCount: number;
  changedFilePaths: string[] | null;
  // The folder a scan in flight is opening ("" when idle). The current
  // workspace stays loaded and usable until that scan succeeds.
  scanningPath: string;
  // Last failed scan, shown as an explained, dismissible notice; the previous
  // workspace (if any) is still the active one.
  scanError: ScanFailure | null;
};

export type ScanFailure = { path: string; message: string };

type VaultAction =
  | { type: "pathInput/changed"; value: string }
  | { type: "preferAiDocs/changed"; value: boolean }
  | { type: "scan/started"; path: string; preferAiDocs: boolean }
  | { type: "scan/resultLoaded"; result: ScanResult }
  | { type: "scan/finished"; result: ScanResult }
  | { type: "scan/failed"; path: string; message: string }
  | { type: "scanError/dismissed" }
  | { type: "validPaths/loaded"; paths: PathEntry[]; preserveOrder: boolean }
  | { type: "folder/openingChanged"; path: string }
  | { type: "file/openingChanged"; path: string }
  | { type: "folderPicker/changed"; value: boolean }
  | { type: "watchRefresh/changed"; value: boolean }
  | { type: "changedFiles/changed"; count: number; paths: string[] | null };

type VaultContextValue = VaultState & {
  beginScan: (path: string, preferAiDocs: boolean) => void;
  dismissScanError: () => void;
  failScan: (path: string, message: string) => void;
  finishScan: (result: ScanResult) => void;
  loadValidPaths: (paths: PathEntry[], options?: { preserveOrder?: boolean }) => void;
  runScan: (request: ScanRunRequest) => Promise<ScanResult>;
  setChangedFileCount: (value: number) => void;
  setChangedFiles: (count: number, paths: string[] | null) => void;
  setOpeningFilePath: (path: string) => void;
  setOpeningFolderPath: (path: string) => void;
  setPathInput: (value: string) => void;
  setPickingFolder: (value: boolean) => void;
  setPreferAiDocs: (value: boolean) => void;
  setScannedVault: (result: ScanResult) => void;
  setVaultFingerprint: (fingerprint: VaultFingerprintResult | null) => void;
  setWatchRefresh: (value: boolean) => void;
};

const initialVaultState: VaultState = {
  pathInput: import.meta.env.VITE_DEFAULT_SCAN_PATH || "",
  preferAiDocs: true,
  scanStatus: "idle",
  scanResult: null,
  vaultId: "",
  validPaths: [],
  openingFolderPath: "",
  openingFilePath: "",
  pickingFolder: false,
  watchRefresh: false,
  changedFileCount: 0,
  changedFilePaths: [],
  scanningPath: "",
  scanError: null,
};

const VaultContext = createContext<VaultContextValue | null>(null);

function pathEntryKey(entry: PathEntry) {
  return `${entry.path}\n${entry.vault_root}`;
}

function preserveValidPathOrder(current: PathEntry[], next: PathEntry[]) {
  const nextByKey = new Map(next.map((entry) => [pathEntryKey(entry), entry]));
  const ordered = current.flatMap((entry) => {
    const nextEntry = nextByKey.get(pathEntryKey(entry));
    return nextEntry ? [nextEntry] : [];
  });
  const orderedKeys = new Set(ordered.map(pathEntryKey));
  return [...ordered, ...next.filter((entry) => !orderedKeys.has(pathEntryKey(entry)))];
}

function vaultReducer(state: VaultState, action: VaultAction): VaultState {
  switch (action.type) {
    case "pathInput/changed":
      return { ...state, pathInput: action.value };
    case "preferAiDocs/changed":
      return { ...state, preferAiDocs: action.value };
    case "scan/started":
      return {
        ...state,
        pathInput: action.path,
        preferAiDocs: action.preferAiDocs,
        scanStatus: "scanning",
        // vaultId and the change counters are kept: the current workspace stays
        // readable while the new one scans (it used to go blank immediately).
        scanningPath: action.path,
        scanError: null,
      };
    case "scan/resultLoaded":
      return {
        ...state,
        scanResult: action.result,
        vaultId: action.result.vault_id,
      };
    case "scan/finished":
      return {
        ...state,
        scanResult: action.result,
        vaultId: action.result.vault_id,
        scanStatus: action.result.documents.length ? "loaded" : "empty",
        changedFileCount: 0,
        changedFilePaths: [],
        scanningPath: "",
      };
    case "scan/failed":
      return { ...state, scanStatus: "error", scanningPath: "", scanError: { path: action.path, message: action.message } };
    case "scanError/dismissed":
      return state.scanError ? { ...state, scanError: null } : state;
    case "validPaths/loaded":
      return {
        ...state,
        validPaths: action.preserveOrder ? preserveValidPathOrder(state.validPaths, action.paths) : action.paths,
      };
    case "folder/openingChanged":
      return { ...state, openingFolderPath: action.path };
    case "file/openingChanged":
      return { ...state, openingFilePath: action.path };
    case "folderPicker/changed":
      return { ...state, pickingFolder: action.value };
    case "watchRefresh/changed":
      return { ...state, watchRefresh: action.value };
    case "changedFiles/changed":
      return { ...state, changedFileCount: action.count, changedFilePaths: action.paths };
    default:
      return state;
  }
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(vaultReducer, initialVaultState);
  const queryClient = useQueryClient();
  const vaultFingerprintRef = useRef<VaultFingerprintResult | null>(null);

  useVaultFingerprintWatch({
    vaultId: state.vaultId,
    enabled: state.watchRefresh,
    fingerprintRef: vaultFingerprintRef,
    onChanged: (result) => {
      dispatch({ type: "changedFiles/changed", count: result.count, paths: result.paths });
      // Connections (backlinks/links/tags/facets) use staleTime: Infinity, so they
      // only refresh when files actually change. A backlink for doc A can change when
      // *any* doc that links to A changes, so invalidate the whole `connections`
      // prefix rather than a per-path key. `count > 0` means the watch saw real
      // filesystem changes (null = poll error, 0 = no change → no refetch).
      if (result.count > 0) {
        void queryClient.invalidateQueries({ queryKey: ["connections"] });
      }
    },
  });

  const setVaultFingerprint = useCallback((fingerprint: VaultFingerprintResult | null) => {
    vaultFingerprintRef.current = fingerprint;
  }, []);

  const runScan = useCallback(
    async ({ path, preferAiDocs, fresh = true }: ScanRunRequest) => {
      const scanPath = path.trim();
      const queryKey = qk.scan.result(scanPath, preferAiDocs);
      if (fresh) {
        await queryClient.invalidateQueries({ queryKey, refetchType: "none" });
      }
      return queryClient.fetchQuery({
        queryKey,
        queryFn: () => scan(scanPath, preferAiDocs),
        staleTime: SCAN_RESULT_STALE_TIME_MS,
      });
    },
    [queryClient],
  );

  const value = useMemo<VaultContextValue>(
    () => ({
      ...state,
      beginScan: (path, preferAiDocs) => dispatch({ type: "scan/started", path, preferAiDocs }),
      dismissScanError: () => dispatch({ type: "scanError/dismissed" }),
      failScan: (path, message) => dispatch({ type: "scan/failed", path, message }),
      finishScan: (result) => dispatch({ type: "scan/finished", result }),
      loadValidPaths: (paths, options = {}) =>
        dispatch({ type: "validPaths/loaded", paths, preserveOrder: Boolean(options.preserveOrder) }),
      runScan,
      setChangedFileCount: (value) => dispatch({ type: "changedFiles/changed", count: value, paths: value > 0 ? null : [] }),
      setChangedFiles: (count, paths) => dispatch({ type: "changedFiles/changed", count, paths }),
      setOpeningFilePath: (path) => dispatch({ type: "file/openingChanged", path }),
      setOpeningFolderPath: (path) => dispatch({ type: "folder/openingChanged", path }),
      setPathInput: (value) => dispatch({ type: "pathInput/changed", value }),
      setPickingFolder: (value) => dispatch({ type: "folderPicker/changed", value }),
      setPreferAiDocs: (value) => dispatch({ type: "preferAiDocs/changed", value }),
      setScannedVault: (result) => dispatch({ type: "scan/resultLoaded", result }),
      setVaultFingerprint,
      setWatchRefresh: (value) => dispatch({ type: "watchRefresh/changed", value }),
    }),
    [runScan, state, setVaultFingerprint],
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const context = useContext(VaultContext);
  if (!context) {
    throw new Error("useVault must be used inside VaultProvider");
  }
  return context;
}
