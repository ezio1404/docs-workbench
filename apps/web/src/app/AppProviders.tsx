import { QueryClientProvider } from "@tanstack/react-query";
import { Outlet, useLocation } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { AppShell } from "@/app/AppShell";
import { CommandPaletteProvider } from "@/features/command-palette/CommandPaletteProvider";
import { CompareProvider } from "@/features/compare/CompareProvider";
import { EditorProvider } from "@/features/editor/EditorProvider";
import { MarksProvider } from "@/features/marks/MarksProvider";
import { ReaderResourceCacheProvider } from "@/features/reader-cache/ReaderResourceCacheProvider";
import { ReaderProvider, useReader } from "@/features/reader/ReaderProvider";
import { SearchProvider } from "@/features/search/SearchProvider";
import { SettingsProvider } from "@/features/settings/SettingsProvider";
import { ThemeProvider } from "@/features/theme/ThemeProvider";
import { VaultProvider, useVault } from "@/features/vault/VaultProvider";
import { WorkspaceProvider } from "@/features/workspace/WorkspaceProvider";
import { queryClient } from "@/lib/queryClient";
import { readCompactUrlState, type CompactUrlState } from "@/lib/urlState";

// Opt-in (VITE_ROUTER_DEVTOOLS=1): mounted, the panel rebuilt ~280 DOM nodes on
// every navigation commit, the largest per-click DOM churn in dev.
const RouterDevtools = import.meta.env.DEV && import.meta.env.VITE_ROUTER_DEVTOOLS === "1"
  ? lazy(() =>
      import("@tanstack/router-devtools").then((module) => ({
        default: module.TanStackRouterDevtools,
      })),
    )
  : null;

// Operational/utility routes that render OUTSIDE the AppShell workspace chrome —
// bare, full-page. The workspace *providers* stay mounted (cheap context/state);
// only AppShell (the tree + reader render, the heavy part) is skipped. Keeping the
// providers mounted avoids a navigation race where the leaving workspace route
// renders for one frame while its providers are torn down (it crashed on
// useMarks/useReader/useWorkspaceRouteContext otherwise).
const STANDALONE_PREFIXES = ["/indexing", "/devices", "/documents/"];

function isStandalonePath(pathname: string): boolean {
  return STANDALONE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p));
}

// Root layout: the providers EVERY route needs (server cache, theme, settings,
// command palette, vault identity), then the always-mounted workspace stack.
export function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SettingsProvider>
          <CommandPaletteProvider>
            <VaultProvider>
              <WorkspaceLayout />
            </VaultProvider>
          </CommandPaletteProvider>
        </SettingsProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

// Workspace layout: the workspace provider stack, always mounted so context
// (reader tabs, marks, search) survives navigation to/from standalone routes
// without a teardown race. The AppShell-vs-bare-Outlet branch happens below the
// providers, in WorkspaceChrome.
function WorkspaceLayout() {
  const [initialUrlState] = useState<CompactUrlState>(() => readCompactUrlState());

  // Provider order is intentional:
  // editor -> workspace -> reader -> compare -> search -> reader cache -> marks -> chrome.
  return (
    <EditorProvider>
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
              <WorkspaceChrome initialUrlState={initialUrlState} />
              {RouterDevtools ? (
                <Suspense fallback={null}>
                  <RouterDevtools initialIsOpen={false} position="bottom-right" />
                </Suspense>
              ) : null}
            </SearchProvider>
          </CompareProvider>
        </ReaderProvider>
      </WorkspaceProvider>
    </EditorProvider>
  );
}

// Sits below every workspace provider (incl. Marks), so the leaving route's hooks
// keep working during a transition. Renders the full AppShell for workspace routes
// and a bare <Outlet /> for standalone routes — the standalone page renders inside
// the (idle) providers but without the AppShell chrome.
function WorkspaceChrome({ initialUrlState }: { initialUrlState: CompactUrlState }) {
  const { vaultId } = useVault();
  const { activeDocument } = useReader();
  // Select the boolean, not the location: ?d= / &h= writes on every file switch
  // must not re-render the shell.
  const standalone = useLocation({ select: (location) => isStandalonePath(location.pathname) });

  return (
    <ReaderResourceCacheProvider>
      <MarksProvider activeDocument={activeDocument} vaultId={vaultId}>
        {standalone ? <Outlet /> : <AppShell initialUrlState={initialUrlState} />}
      </MarksProvider>
    </ReaderResourceCacheProvider>
  );
}
