import { useQuery } from "@tanstack/react-query";
import { History } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";

import { listBoardVersions, type BoardVersion } from "@/lib/api";
import { qk } from "@/lib/queryKeys";

const KIND_LABEL: Record<string, string> = { auto: "Auto", named: "Version", restore: "Restored" };

function formatWhen(ts: string) {
  const date = new Date(ts);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay
    ? date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : date.toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Git-like history for the open board: named versions are kept forever, auto
// checkpoints are thinned (newest 20 + one per day for 30 days). Restoring
// first checkpoints the current state, so a restore can itself be undone here.
export function BoardHistoryMenu({
  boardName,
  onFlash,
  onRestore,
  onSaveVersion,
  onDisk,
  vaultId,
}: {
  boardName: string;
  onFlash: (message: string) => void;
  onRestore: (versionId: number) => Promise<void>;
  onSaveVersion: (message: string) => Promise<BoardVersion>;
  onDisk: boolean;
  vaultId: string;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const versionsQuery = useQuery({
    queryKey: qk.boards.versions(vaultId, boardName),
    queryFn: ({ signal }) => listBoardVersions(vaultId, boardName, { signal }),
    enabled: open && onDisk,
  });

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const run = async (action: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await action();
      await versionsQuery.refetch();
      onFlash(done);
    } catch (error) {
      onFlash((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveVersion = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      await onSaveVersion(message.trim());
      setMessage("");
    }, "Version saved");
  };

  const handleRestore = (version: BoardVersion) => {
    const label = version.message || `${KIND_LABEL[version.kind] ?? version.kind} · ${formatWhen(version.ts)}`;
    if (!window.confirm(`Restore "${label}"? The current board is saved to history first, so you can undo this.`)) return;
    void run(() => onRestore(version.id), "Restored");
  };

  const versions = versionsQuery.data?.versions ?? [];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted"
        title="Version history"
      >
        <History className="h-3.5 w-3.5" />
        History
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Board version history"
          className="absolute left-0 top-8 z-50 w-80 rounded-md border bg-background p-2 shadow-lg"
        >
          <form onSubmit={handleSaveVersion} className="flex gap-1">
            <input
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Name this version (optional)"
              aria-label="Version name"
              maxLength={200}
              className="h-7 min-w-0 flex-1 rounded-md border bg-background px-2 text-xs"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-7 shrink-0 items-center rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
            >
              Save version
            </button>
          </form>
          <div className="mt-2 max-h-80 overflow-y-auto">
            {!onDisk ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">History starts once the board is saved.</p>
            ) : versionsQuery.isLoading ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">Loading…</p>
            ) : versions.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">No versions yet.</p>
            ) : (
              <ul className="space-y-1">
                {versions.map((version) => (
                  <li key={version.id} className="flex items-center gap-2 rounded px-1 py-1 text-xs hover:bg-muted">
                    <div className="min-w-0 flex-1">
                      <div className="truncate">
                        <span
                          className={`mr-1.5 rounded px-1 py-px text-[10px] font-semibold uppercase ${
                            version.kind === "named" ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                          }`}
                        >
                          {KIND_LABEL[version.kind] ?? version.kind}
                        </span>
                        {version.message || formatWhen(version.ts)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {version.message ? `${formatWhen(version.ts)} · ` : ""}
                        {version.shapes} shape{version.shapes === 1 ? "" : "s"}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRestore(version)}
                      className="shrink-0 rounded border px-1.5 py-0.5 text-[11px] hover:bg-background disabled:opacity-40"
                    >
                      Restore
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
