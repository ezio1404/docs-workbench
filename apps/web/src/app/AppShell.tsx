import { lazy, memo, Suspense } from "react";

import { AIChatDrawerHost, AIChatProvider } from "@/components/AIChatProvider";
import { AppShellHeader } from "@/components/AppShellHeader";
import { AppShellRightAside } from "@/components/AppShellRightAside";
import { AppShellSourceColumn } from "@/components/AppShellSourceColumn";
import { AppShellWorkspaceMain } from "@/components/AppShellWorkspaceMain";
import { ImageLightbox } from "@/components/ImageLightbox";
import { WorkspaceScanErrorNotice, WorkspaceScanOverlay } from "@/components/WorkspaceScanStatus";
import { ShortcutsSheet } from "@/features/keyboard/ShortcutsSheet";
import { useAppShellController } from "@/features/workspace/useAppShellController";
import type { CompactUrlState } from "@/lib/urlState";

const CommandPalette = lazy(() =>
  import("@/components/CommandPalette").then((module) => ({
    default: module.CommandPalette,
  })),
);

// Memoized: its only prop is stable, and the controller subscribes to the
// contexts it needs, so parent re-renders (WorkspaceChrome on reader/vault
// changes) no longer re-render the whole shell on top of its own updates.
export const AppShell = memo(function AppShell({ initialUrlState }: { initialUrlState: CompactUrlState }) {
  const shell = useAppShellController(initialUrlState);

  return (
    <AIChatProvider hydrate={shell.header.activePage === "ask"} workspace={shell.aiWorkspace}>
      <div className="grid h-screen max-lg:h-dvh grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
        {shell.commandPalette.open ? (
          <Suspense fallback={null}>
            <CommandPalette {...shell.commandPalette} />
          </Suspense>
        ) : null}
        {/* Focus/zen mode drops the top nav + page tabs for a distraction-free read. */}
        {!shell.main.readerLayoutFocused && <AppShellHeader {...shell.header} />}
        <div className={`relative ${shell.layoutClassName}`}>
          <AppShellSourceColumn {...shell.sourceColumn} />
          <AppShellWorkspaceMain {...shell.main} />
          <AppShellRightAside {...shell.rightAside} />
          <WorkspaceScanOverlay />
          <WorkspaceScanErrorNotice onRemoveValidPath={shell.header.onRemoveValidPath} onScan={shell.header.onScan} />
        </div>
        <AIChatDrawerHost />
        <ShortcutsSheet {...shell.shortcutsSheet} />
        <ImageLightbox {...shell.imageLightbox} />
      </div>
    </AIChatProvider>
  );
});
