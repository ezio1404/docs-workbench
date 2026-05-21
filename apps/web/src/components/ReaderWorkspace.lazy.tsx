import { Suspense, lazy, type ComponentProps } from "react";
import type { ReaderPage as ReaderPageComponent } from "@/components/reader/ReaderPage";

const ReaderPageImpl = lazy(() =>
  import("@/components/reader/ReaderPage").then((m) => ({ default: m.ReaderPage })),
);

export function ReaderPage(props: ComponentProps<typeof ReaderPageComponent>) {
  return (
    <Suspense fallback={<WorkspaceLazyFallback label="Loading reader workspace..." />}>
      <ReaderPageImpl {...props} />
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
