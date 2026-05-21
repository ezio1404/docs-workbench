import type { ComponentProps } from "react";

import { ComparePanel } from "@/components/CompareWorkspace";

export type CompareBottomPanelProps = ComponentProps<typeof ComparePanel>;

export function CompareBottomPanel(props: CompareBottomPanelProps) {
  return <ComparePanel {...props} />;
}
