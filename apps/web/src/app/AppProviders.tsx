import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";

import { AppShell } from "@/app/AppShell";
import { CommandPaletteProvider } from "@/features/command-palette/CommandPaletteProvider";
import { CompareProvider } from "@/features/compare/CompareProvider";
import { MarksProvider } from "@/features/marks/MarksProvider";
import { ReaderResourceCacheProvider } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { ReaderProvider, useReader } from "@/features/reader/ReaderProvider";
import { SearchProvider } from "@/features/search/SearchProvider";
import { ThemeProvider } from "@/features/theme/ThemeProvider";
import { VaultProvider, useVault } from "@/features/vault/VaultProvider";
import { WorkspaceProvider } from "@/features/workspace/WorkspaceProvider";
import { queryClient } from "@/lib/queryClient";
import { readCompactUrlState, type CompactUrlState } from "@/lib/urlState";

const RouterDevtools = import.meta.env.DEV
  ? lazy(() =>
      import("@tanstack/router-devtools").then((module) => ({
        default: module.TanStackRouterDevtools,
      })),
    )
  : null;

export function AppProviders() {
  const [initialUrlState] = useState<CompactUrlState>(() => readCompactUrlState());

  // Provider order is intentional: server cache -> theme/commands -> vault ->
  // workspace -> reader -> compare -> search -> reader cache -> marks -> shell.
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <CommandPaletteProvider>
          <VaultProvider>
            <WorkspaceProvider
              initialAiContextMode={initialUrlState.aiContextMode}
              initialPage={initialUrlState.page || "reader"}
            >
              <ReaderProvider initialRightPanelTab={initialUrlState.panel || "outline"}>
                <CompareProvider
                  initialCompareLimit={initialUrlState.compareLimit}
                  initialCompareMode={initialUrlState.compareMode}
                  initialSyncScroll={initialUrlState.syncScroll}
                >
                  <SearchProvider initialQuery={initialUrlState.query || ""}>
                    <ReaderMarksBridge initialUrlState={initialUrlState} />
                    {RouterDevtools ? (
                      <Suspense fallback={null}>
                        <RouterDevtools initialIsOpen={false} position="bottom-right" />
                      </Suspense>
                    ) : null}
                  </SearchProvider>
                </CompareProvider>
              </ReaderProvider>
            </WorkspaceProvider>
          </VaultProvider>
        </CommandPaletteProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

function ReaderMarksBridge({ initialUrlState }: { initialUrlState: CompactUrlState }) {
  const { vaultId } = useVault();
  const { activeDocument } = useReader();

  return (
    <ReaderResourceCacheProvider>
      <MarksProvider activeDocument={activeDocument} vaultId={vaultId}>
        <AppShell initialUrlState={initialUrlState} />
      </MarksProvider>
    </ReaderResourceCacheProvider>
  );
}
