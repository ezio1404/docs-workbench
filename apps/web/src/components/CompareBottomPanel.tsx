import { lazy, Suspense, type ComponentProps } from "react";

import type { ComparePanel as ComparePanelComponent } from "@/components/CompareWorkspace";

export type CompareBottomPanelProps = ComponentProps<typeof ComparePanelComponent>;

const ComparePanel = lazy(() =>
  import("@/components/CompareWorkspace").then((module) => ({
    default: module.ComparePanel,
  })),
);

export function CompareBottomPanel(props: CompareBottomPanelProps) {
  return (
    <Suspense fallback={<ComparePanelFallback />}>
      <ComparePanel {...props} />
    </Suspense>
  );
}

function ComparePanelFallback() {
  return <div className="rounded-md border bg-background p-3 text-sm text-muted-foreground">Loading compare panel...</div>;
}
