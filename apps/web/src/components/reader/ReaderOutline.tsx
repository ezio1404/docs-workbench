import { useReaderHeading } from "@/features/reader/readerHeadingStore";
import type { Heading, ReadResult, SearchMatch } from "@/lib/api";
import { headingKey } from "@/lib/markdown/shared";
import { isViewOnlyDocument, rendererLabel } from "@/lib/workbench";
import { cn } from "@/lib/utils";

export function Outline({
  document,
  searchResults,
  onHeadingSelect,
}: {
  document: ReadResult | null;
  searchResults: SearchMatch[];
  onHeadingSelect: (heading: Heading) => void;
}) {
  // Subscribed here, not passed down: a heading change re-renders the outline only.
  const activeHeadingKey = useReaderHeading((state) => state.key);
  if (!document) {
    return <p className="text-sm text-muted-foreground">No file selected.</p>;
  }
  return (
    <div className="space-y-5">
      {isViewOnlyDocument(document) && (
        <div className="rounded-md border bg-muted/45 px-2 py-1.5 text-sm text-muted-foreground">
          <div className="text-xs font-semibold uppercase">View only</div>
          <div>{rendererLabel(document.renderer)} is not included in search, AI context, or compare.</div>
        </div>
      )}
      {document.headings.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Outline</h2>
          <div className="space-y-1">
            {document.headings.map((heading) => {
              const isActive = headingKey(heading) === activeHeadingKey;
              return (
                <button
                  key={`${heading.line}-${heading.slug}`}
                  className={cn(
                    "block w-full rounded-md border border-transparent px-2 py-1 text-left text-sm hover:bg-muted",
                    isActive && "border-primary/40 bg-primary text-primary-foreground hover:bg-primary",
                  )}
                  style={{ paddingLeft: `${Math.max(0, heading.level - 1) * 10 + 8}px` }}
                  type="button"
                  onClick={() => onHeadingSelect(heading)}
                >
                  <span className="block truncate">{heading.title}</span>
                  {isActive && <span className="block text-xs text-primary-foreground/75">line {heading.line}</span>}
                </button>
              );
            })}
          </div>
        </section>
      )}
      {searchResults.length > 0 && (
        <section>
          <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">
            Search Results{searchResults.length > 12 ? ` · showing 12 of ${searchResults.length}` : ""}
          </h2>
          <div className="space-y-2">
            {searchResults.slice(0, 12).map((match) => (
              <div key={`${match.path}-${match.line}`} className="rounded-md border p-2 text-sm">
                <div className="truncate font-medium">{match.path}</div>
                <div className="text-xs text-muted-foreground">line {match.line}</div>
                <div className="mt-1 text-muted-foreground">{match.text}</div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
