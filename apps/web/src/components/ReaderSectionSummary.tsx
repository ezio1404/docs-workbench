import { DocumentTypePill } from "@/components/DocumentTypePill";
import { findActiveHeading, useReaderHeading } from "@/features/reader/readerHeadingStore";
import type { ReadResult } from "@/lib/api";

export function ReaderSectionSummary({ document }: { document: ReadResult | null }) {
  const activeHeading = findActiveHeading(document?.headings, useReaderHeading((state) => state.key));
  if (!document || document.headings.length === 0) return null;

  return (
    <section className="rounded-md border border-primary/30 bg-accent px-2.5 py-2 text-accent-foreground shadow-sm">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold uppercase">Current section</div>
        <DocumentTypePill document={document} size="md" />
      </div>
      <div className="mt-1 truncate font-medium">{activeHeading?.title || "Top of document"}</div>
      {activeHeading && <div className="mt-0.5 text-xs opacity-80">line {activeHeading.line}</div>}
    </section>
  );
}
