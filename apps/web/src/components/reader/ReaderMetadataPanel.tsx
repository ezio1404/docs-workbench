import { parseFrontmatterRows } from "@/lib/workbench";

export function MetadataPanel({ frontmatter }: { frontmatter: string }) {
  if (!frontmatter.trim()) return null;
  const rows = parseFrontmatterRows(frontmatter);
  return (
    <section className="metadata-panel rounded-lg border bg-background p-4">
      <h2 className="mb-2 text-xs font-bold uppercase text-muted-foreground">Metadata</h2>
      {rows.length > 0 && (
        <div className="grid gap-x-3 gap-y-1 text-sm sm:grid-cols-[minmax(90px,160px)_minmax(0,1fr)]">
          {rows.map((row) => (
            <div key={row.key} className="contents">
              <div className="font-medium text-muted-foreground">{row.key}</div>
              <div className="min-w-0 break-words">{row.value || "(empty)"}</div>
            </div>
          ))}
        </div>
      )}
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer text-muted-foreground">Raw frontmatter</summary>
        <pre className="mt-2 overflow-auto rounded-md bg-muted p-3 text-xs">
          <code>{frontmatter}</code>
        </pre>
      </details>
    </section>
  );
}
