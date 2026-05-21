import type { CommandPaletteItem } from "@/components/CommandPalette";
import type { CompareInteractions } from "@/features/compare/useCompareInteractions";
import type { MarkNavigation } from "@/features/marks/useMarkNavigation";
import { useReader } from "@/features/reader/ReaderProvider";
import type { ReaderLifecycle } from "@/features/reader/useReaderLifecycle";
import { useSearch } from "@/features/search/SearchProvider";
import type { SearchInteractions } from "@/features/search/useSearchInteractions";
import { useTheme } from "@/features/theme/ThemeProvider";
import { useVault } from "@/features/vault/VaultProvider";
import type { HandleScan } from "@/features/vault/useScanRestore";
import type { VaultActions } from "@/features/vault/useVaultActions";
import { useWorkspace } from "@/features/workspace/WorkspaceProvider";
import type { DocumentSummary } from "@/lib/api";
import { isViewOnlyDocument } from "@/lib/workbench";

export type UseCommandItemsBindings = {
  ai: {
    aiIncludedPaths: string[];
    aiReady: boolean;
  };
  compare: Pick<CompareInteractions, "startCompareFromReader">;
  documentsByPath: Record<string, DocumentSummary>;
  reader: Pick<ReaderLifecycle, "openReaderTab"> & Pick<MarkNavigation, "scrollToHeading">;
  search: Pick<SearchInteractions, "handleSearch">;
  vault: Pick<VaultActions, "handleOpenFile" | "handleOpenFolder"> & {
    handleScan: HandleScan;
  };
};

export function useCommandItems(bindings: UseCommandItemsBindings): CommandPaletteItem[] {
  const {
    ai,
    compare,
    documentsByPath,
    reader,
    search,
    vault,
  } = bindings;
  const { activeDocument, pinnedDocs, recentFiles } = useReader();
  const { query } = useSearch();
  const { dark, toggleTheme } = useTheme();
  const { pathInput, scanResult, scanStatus, vaultId } = useVault();
  const { activatePage } = useWorkspace();
  const headerFolderTarget = (scanResult?.root || pathInput).trim();

  return [
    {
      id: "scan-folder",
      label: "Scan selected folder",
      detail: pathInput.trim() || "No folder selected",
      disabled: !pathInput.trim() || scanStatus === "scanning",
      run: () => void vault.handleScan(),
    },
    {
      id: "search-vault",
      label: query.trim() ? `Search vault for "${query.trim()}"` : "Open Search",
      detail: vaultId ? "Search loaded documents" : "Scan a vault first",
      disabled: !vaultId,
      run: () => (query.trim() ? void search.handleSearch() : activatePage("search")),
    },
    {
      id: "compare-current",
      label: "Compare current file",
      detail: activeDocument?.path || "No reader file selected",
      disabled: !activeDocument || isViewOnlyDocument(activeDocument),
      run: compare.startCompareFromReader,
    },
    {
      id: "ask-ai",
      label: "Ask AI",
      detail: ai.aiReady
        ? `${ai.aiIncludedPaths.length} path${ai.aiIncludedPaths.length === 1 ? "" : "s"} included`
        : "Open a file or compare result first",
      disabled: !ai.aiReady,
      run: () => activatePage("ask"),
    },
    {
      id: "open-current-editor",
      label: "Open current file in editor",
      detail: activeDocument?.path || "No reader file selected",
      disabled: !activeDocument,
      run: () => activeDocument && void vault.handleOpenFile(activeDocument.path),
    },
    {
      id: "reveal-folder",
      label: "Reveal active folder",
      detail: headerFolderTarget || "No folder selected",
      disabled: !headerFolderTarget,
      run: () => void vault.handleOpenFolder(headerFolderTarget),
    },
    {
      id: "toggle-theme",
      label: "Toggle theme",
      detail: dark ? "Switch to light" : "Switch to dark",
      run: toggleTheme,
    },
    ...pinnedDocs
      .filter((path) => documentsByPath[path])
      .slice(0, 8)
      .map((path) => ({
        id: `pin:${path}`,
        label: `Open pinned: ${documentsByPath[path].name}`,
        detail: path,
        run: () => reader.openReaderTab(path),
      })),
    ...recentFiles
      .filter((path) => documentsByPath[path])
      .slice(0, 8)
      .map((path) => ({
        id: `recent:${path}`,
        label: `Open recent: ${documentsByPath[path].name}`,
        detail: path,
        run: () => reader.openReaderTab(path),
      })),
    ...(activeDocument?.headings || []).slice(0, 12).map((heading) => ({
      id: `heading:${heading.line}:${heading.slug}`,
      label: `Jump heading: ${heading.title}`,
      detail: activeDocument?.path || "",
      run: () => reader.scrollToHeading(heading),
    })),
  ];
}
