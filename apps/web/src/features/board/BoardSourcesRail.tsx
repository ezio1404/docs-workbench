import { memo, useMemo } from "react";
import { useValue, type Editor } from "tldraw";

// Every card carrying meta.path, deduped and sorted. Subscribed here (not in
// the route) and reduced to one string key, so a shape edit that doesn't change
// the set of sources re-renders nothing. The old version returned a fresh array
// on every store change, re-rendering the whole route on each edit.
export const BoardSourcesRail = memo(function BoardSourcesRail({
  editor,
  selectedPath,
}: {
  editor: Editor | null;
  selectedPath: string | null;
}) {
  const pathsKey = useValue(
    "board source paths",
    () => {
      if (!editor) return "";
      const paths = new Set<string>();
      for (const shape of editor.getCurrentPageShapes()) {
        if (typeof shape.meta?.path === "string") paths.add(shape.meta.path);
      }
      return [...paths].sort((a, b) => a.localeCompare(b)).join("\n");
    },
    [editor],
  );
  const paths = useMemo(() => (pathsKey ? pathsKey.split("\n") : []), [pathsKey]);

  const focusCard = (path: string) => {
    const shape = editor?.getCurrentPageShapes().find((item) => item.meta?.path === path);
    if (!editor || !shape) return;
    editor.select(shape.id);
    editor.zoomToSelection({ animation: { duration: 200 } });
  };

  return (
    <>
      <div className="border-b px-3 py-2 text-xs font-semibold text-muted-foreground">Sources ({paths.length})</div>
      {paths.length === 0 ? (
        <p className="px-3 py-2 text-xs text-muted-foreground">Add sources with the search box to see them listed here.</p>
      ) : (
        <ul className="flex-1 overflow-y-auto p-1">
          {paths.map((path) => (
            <li key={path}>
              <button
                type="button"
                onClick={() => focusCard(path)}
                className={`block w-full truncate rounded px-2 py-1 text-left text-xs hover:bg-muted ${
                  path === selectedPath ? "bg-muted font-medium" : ""
                }`}
                title={path}
              >
                {path.split("/").pop() ?? path}
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
});
