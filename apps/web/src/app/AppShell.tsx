import { AIChatDrawerHost, AIChatProvider } from "@/components/AIChatProvider";
import { AppShellHeader } from "@/components/AppShellHeader";
import { AppShellRightAside } from "@/components/AppShellRightAside";
import { AppShellSourceColumn } from "@/components/AppShellSourceColumn";
import { AppShellWorkspaceMain } from "@/components/AppShellWorkspaceMain";
import { CommandPalette } from "@/components/CommandPalette";
import { ImageLightbox } from "@/components/ImageLightbox";
import { useAppShellController } from "@/features/workspace/useAppShellController";
import type { CompactUrlState } from "@/lib/urlState";

export function AppShell({ initialUrlState }: { initialUrlState: CompactUrlState }) {
  const shell = useAppShellController(initialUrlState);

  return (
    <AIChatProvider workspace={shell.aiWorkspace}>
      <div className="grid h-screen grid-rows-[auto_minmax(0,1fr)] overflow-hidden">
        <CommandPalette {...shell.commandPalette} />
        <AppShellHeader {...shell.header} />
        <div className={shell.layoutClassName}>
          <AppShellSourceColumn {...shell.sourceColumn} />
          <AppShellWorkspaceMain {...shell.main} />
          <AppShellRightAside {...shell.rightAside} />
        </div>
        <AIChatDrawerHost />
        <ImageLightbox {...shell.imageLightbox} />
      </div>
    </AIChatProvider>
  );
}
