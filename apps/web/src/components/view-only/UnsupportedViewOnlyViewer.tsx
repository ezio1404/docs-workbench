import { ViewerShell } from "@/components/view-only/ViewerShell";
import type { ReadResult } from "@/lib/api";
import { rendererLabel } from "@/lib/workbench";

export function UnsupportedViewOnlyViewer({ document }: { document: ReadResult }) {
  return (
    <ViewerShell description={document.path} title={document.name}>
      <div className="p-4 text-sm text-muted-foreground">{rendererLabel(document.renderer)} rendering is not available.</div>
    </ViewerShell>
  );
}
