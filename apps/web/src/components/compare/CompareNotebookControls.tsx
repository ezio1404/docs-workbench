import { useState } from "react";
import { Loader2, Save } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useNotebooks } from "@/features/notebooks/useNotebooks";
import { createNotebook } from "@/lib/api";

// P-g Notebook × Compare: load a saved notebook into the basket, or save the
// current basket as a new notebook. Compare is the curation surface — its
// "Add files" tree is where a source bundle gets assembled, so create lives here.
export function CompareNotebookControls({
  vaultId,
  selectedPaths,
  onSetComparePaths,
}: {
  vaultId: string;
  selectedPaths: string[];
  onSetComparePaths: (paths: string[]) => void;
}) {
  const { notebooks, invalidate } = useNotebooks(vaultId);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    const trimmed = name.trim();
    if (!trimmed || selectedPaths.length === 0) return;
    setBusy(true);
    setError("");
    try {
      await createNotebook(vaultId, trimmed, selectedPaths);
      await invalidate();
      setNaming(false);
      setName("");
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save notebook");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <select
        aria-label="Load notebook"
        className="h-8 max-w-44 rounded-md border bg-background px-2 text-xs disabled:opacity-50"
        value=""
        disabled={notebooks.length === 0 || busy}
        title={notebooks.length === 0 ? "No notebooks yet — save the basket as one" : "Replace the basket with a notebook's sources (capped at Max)"}
        onChange={(event) => {
          const picked = notebooks.find((candidate) => candidate.id === event.target.value);
          if (picked) onSetComparePaths(picked.paths);
        }}
      >
        <option value="" disabled>
          {notebooks.length === 0 ? "No notebooks" : "Load notebook…"}
        </option>
        {notebooks.map((candidate) => (
          <option key={candidate.id} value={candidate.id}>
            {candidate.name} ({candidate.paths.length})
          </option>
        ))}
      </select>
      {naming ? (
        <>
          <input
            className="h-8 w-36 rounded-md border bg-background px-2 text-xs"
            placeholder="Notebook name"
            value={name}
            disabled={busy}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void save();
              if (event.key === "Escape") setNaming(false);
            }}
          />
          <Button size="sm" variant="secondary" disabled={busy || !name.trim()} onClick={() => void save()}>
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save
          </Button>
        </>
      ) : (
        <Button
          size="sm"
          variant="secondary"
          disabled={selectedPaths.length === 0}
          title="Save the basket as a named notebook usable as Search/Ask scope"
          onClick={() => setNaming(true)}
        >
          <Save className="h-3.5 w-3.5" />
          Save as notebook
        </Button>
      )}
      {error && <span className="text-xs text-red-600">{error}</span>}
    </div>
  );
}
