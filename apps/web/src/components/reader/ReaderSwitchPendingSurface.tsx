export function ReaderSwitchPendingSurface({
  loadingName,
  loadingPath,
}: {
  loadingName: string;
  loadingPath: string;
}) {
  return (
    <div
      className="rounded-lg border bg-background p-6 text-sm text-muted-foreground"
      role="status"
      aria-live="polite"
      aria-label={`Opening reader file ${loadingPath}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <span className="reader-loading-spinner" aria-hidden="true" />
        <span className="min-w-0">
          <span className="block truncate font-semibold text-foreground">{loadingName}</span>
          <span className="mt-1 block truncate text-xs">{loadingPath}</span>
        </span>
      </div>
    </div>
  );
}
