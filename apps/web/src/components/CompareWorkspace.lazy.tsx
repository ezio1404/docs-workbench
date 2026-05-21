import { Suspense, lazy, type ComponentProps } from "react";
import type { ComparePage as ComparePageComponent } from "@/components/compare/ComparePage";

const ComparePageImpl = lazy(() =>
  import("@/components/compare/ComparePage").then((m) => ({ default: m.ComparePage })),
);

export function ComparePage(props: ComponentProps<typeof ComparePageComponent>) {
  return (
    <Suspense fallback={<WorkspaceLazyFallback label="Loading compare workspace..." />}>
      <ComparePageImpl {...props} />
    </Suspense>
  );
}

function WorkspaceLazyFallback({ label }: { label: string }) {
  return (
    <div className="flex min-h-[320px] items-center justify-center rounded-lg border border-dashed bg-muted/25 p-8 text-center text-sm text-muted-foreground">
      {label}
    </div>
  );
}
