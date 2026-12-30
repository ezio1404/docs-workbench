import { folderKey } from "@/features/devices/format";
import type { LanActionRequest } from "@/features/devices/lanApi";
import type { PathEntry } from "@/lib/api";

type Folder = { root: string; label: string; shared: boolean };

/** The saved folders, plus any folder that is shared but no longer saved, so it can still be unshared. */
function foldersToShow(saved: PathEntry[], sharedRoots: string[]): Folder[] {
  const sharedKeys = new Set(sharedRoots.map(folderKey));
  const savedKeys = new Set(saved.map((entry) => folderKey(entry.vault_root)));
  const fromSaved = saved.map((entry) => ({
    root: entry.vault_root,
    label: entry.vault_root,
    shared: sharedKeys.has(folderKey(entry.vault_root)),
  }));
  const onlyShared = sharedRoots
    .filter((root) => !savedKeys.has(folderKey(root)))
    .map((root) => ({ root, label: root, shared: true }));
  return [...fromSaved, ...onlyShared];
}

/** Which folders a phone or tablet may open. Nothing is shared until a box is ticked here. */
export function SharedFolders({
  act,
  disabled,
  isLoading,
  saved,
  sharedRoots,
}: {
  act: (body: LanActionRequest) => void;
  disabled: boolean;
  isLoading: boolean;
  saved: PathEntry[];
  sharedRoots: string[];
}) {
  const folders = foldersToShow(saved, sharedRoots);

  return (
    <section className="rounded-md border bg-background p-4">
      <h2 className="text-sm font-semibold">Folders a device can open</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A phone or tablet sees only the folders ticked here. Every other folder on this PC stays closed to it.
      </p>
      {isLoading ? (
        <p className="mt-3 text-sm text-muted-foreground">Loading folders…</p>
      ) : folders.length === 0 ? (
        <p className="mt-3 text-sm text-muted-foreground">
          No folder has been opened on this PC yet. Open one in the workspace, then come back here.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {folders.map((folder) => (
            <li key={folder.root}>
              <label className="flex cursor-pointer items-start gap-2 text-sm">
                <input
                  checked={folder.shared}
                  className="mt-1"
                  disabled={disabled}
                  onChange={(event) => act({ action: "share", root: folder.root, allow: event.currentTarget.checked })}
                  type="checkbox"
                />
                <span className="break-all font-mono text-xs leading-5">{folder.label}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
