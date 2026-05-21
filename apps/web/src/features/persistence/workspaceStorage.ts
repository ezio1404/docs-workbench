import type { CompareMode, PathEntry } from "@/lib/api";
import type { CurrentSubject, WorkspacePage } from "@/lib/workbench";

export const WORKSPACE_PAGES: WorkspacePage[] = ["reader", "compare", "search", "ask"];
export const LAST_WORKSPACE_KEY = "docs-workbench.last-workspace.v1";

export type StoredWorkspaceState = {
  activePage: WorkspacePage;
  activePath: string | null;
  currentSubject: CurrentSubject | null;
  openTabs: string[];
  compareLimit: number;
  compareMode: CompareMode;
  compareTargetName: string;
  baseCompareSource: string;
  selectedCompareSources: string[];
  selectedCompareFiles: Record<string, string>;
  syncScroll: boolean;
  readerScrollByPath: Record<string, number>;
  recentFiles: string[];
  pinnedDocs: string[];
  dark: boolean;
};

export type LastWorkspaceVault = {
  path: string;
  preferAiDocs: boolean;
  vaultId: string;
  savedAt: string;
};

export function workspaceStorageKey(vaultId: string) {
  return `docs-workbench.workspace.v1:${vaultId}`;
}

export function isWorkspacePage(value: unknown): value is WorkspacePage {
  return typeof value === "string" && WORKSPACE_PAGES.includes(value as WorkspacePage);
}

export function isStoredCurrentSubject(value: unknown): value is CurrentSubject {
  if (!value || typeof value !== "object") return false;
  const subject = value as Partial<CurrentSubject>;
  const hasRequiredStrings =
    typeof subject.path === "string" &&
    typeof subject.name === "string" &&
    typeof subject.source === "string" &&
    typeof subject.folder === "string";
  return hasRequiredStrings && isWorkspacePage(subject.originPage);
}

export function loadWorkspaceState(vaultId: string): Partial<StoredWorkspaceState> | null {
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey(vaultId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredWorkspaceState>;
    return {
      ...parsed,
      activePage: isWorkspacePage(parsed.activePage) ? parsed.activePage : undefined,
      currentSubject: isStoredCurrentSubject(parsed.currentSubject) ? parsed.currentSubject : null,
    };
  } catch {
    return null;
  }
}

export function saveWorkspaceState(vaultId: string, state: StoredWorkspaceState) {
  try {
    window.localStorage.setItem(workspaceStorageKey(vaultId), JSON.stringify(state));
  } catch {
    // Browser storage can be disabled or full; the workspace remains usable.
  }
}

export function getActiveVaultId(): string | null {
  const saved = loadLastWorkspaceVault();
  return saved?.vaultId || null;
}

export function loadLastWorkspaceVault(): LastWorkspaceVault | null {
  try {
    const raw = window.localStorage.getItem(LAST_WORKSPACE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastWorkspaceVault>;
    if (!parsed.path || typeof parsed.path !== "string") return null;
    return {
      path: parsed.path,
      preferAiDocs: typeof parsed.preferAiDocs === "boolean" ? parsed.preferAiDocs : true,
      vaultId: typeof parsed.vaultId === "string" ? parsed.vaultId : "",
      savedAt: typeof parsed.savedAt === "string" ? parsed.savedAt : "",
    };
  } catch {
    return null;
  }
}

export function saveLastWorkspaceVault(path: string, preferAiDocs: boolean, vaultId: string) {
  try {
    window.localStorage.setItem(
      LAST_WORKSPACE_KEY,
      JSON.stringify({
        path,
        preferAiDocs,
        vaultId,
        savedAt: new Date().toISOString(),
      } satisfies LastWorkspaceVault),
    );
  } catch {
    // Browser storage can be disabled or full; manual scanning still works.
  }
}

export function clearLastWorkspaceVault(path?: string) {
  try {
    if (!path) {
      window.localStorage.removeItem(LAST_WORKSPACE_KEY);
      return;
    }
    const saved = loadLastWorkspaceVault();
    if (saved?.path === path) {
      window.localStorage.removeItem(LAST_WORKSPACE_KEY);
    }
  } catch {
    // Browser storage can be disabled; path removal should still succeed.
  }
}

function latestPathEntry(entries: PathEntry[]) {
  const timestamp = (entry: PathEntry) => {
    const parsed = Date.parse(entry.last_scanned_at || "");
    return Number.isFinite(parsed) ? parsed : 0;
  };
  return [...entries].sort((a, b) => timestamp(b) - timestamp(a))[0];
}

export function restoreCandidateFromPaths(entries: PathEntry[]) {
  const saved = loadLastWorkspaceVault();
  if (saved?.path) {
    const savedStillRegistered =
      entries.length === 0 ||
      entries.some(
        (entry) =>
          entry.path === saved.path ||
          entry.normalized_path === saved.path ||
          entry.vault_root === saved.path,
      );
    if (savedStillRegistered) {
      return { path: saved.path, preferAiDocs: saved.preferAiDocs };
    }
  }
  const latest = latestPathEntry(entries);
  return latest ? { path: latest.path, preferAiDocs: latest.prefer_ai_docs ?? true } : null;
}
