import { SlidersHorizontal } from "lucide-react";
import { memo, useEffect, useRef, useState, type ReactNode } from "react";
import { useValue, type Editor } from "tldraw";

import { setBoardUi, useBoardUi, type BoardUiState, type PaperStyle, type RulerUnit } from "@/features/board/boardUiStore";

// Header popover for the board's view preferences (paper, snap, rulers, ...).
// Each control writes the Zustand UI store; the canvas pieces subscribe to
// their own field, so a toggle re-renders only the piece it changes.

const PAPERS: { value: PaperStyle; label: string }[] = [
  { value: "dots", label: "Dots" },
  { value: "ruled", label: "Ruled" },
  { value: "graph", label: "Graph" },
  { value: "blank", label: "Blank" },
];
const UNITS: RulerUnit[] = ["px", "mm", "in"];
const GRID_SIZES = [5, 8, 10, 16, 20, 25, 32, 40];

type Toggle = keyof Pick<BoardUiState, "paperTint" | "grid" | "rulers" | "coordinates" | "crosshair">;

function Check({ field, label, hint }: { field: Toggle; label: string; hint?: string }) {
  const checked = useBoardUi((state) => state[field]);
  return (
    <label className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-xs hover:bg-muted" title={hint}>
      <input type="checkbox" checked={checked} onChange={(event) => setBoardUi({ [field]: event.target.checked })} />
      {label}
    </label>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          onClick={() => onChange(option.value)}
          className={`h-7 flex-1 rounded-md border px-1.5 text-xs ${
            option.value === value ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export const BoardViewMenu = memo(function BoardViewMenu({ editor }: { editor: Editor | null }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const paper = useBoardUi((state) => state.paper);
  const units = useBoardUi((state) => state.units);
  // Grid size is a property of the board (saved with it), not a preference.
  const gridSize = useValue("board grid size", () => editor?.getDocumentSettings().gridSize ?? 10, [editor]);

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

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted"
        title="Paper, grid and rulers"
      >
        <SlidersHorizontal className="h-3.5 w-3.5" />
        View
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="Board view settings"
          className="absolute left-0 top-8 z-50 w-64 space-y-2 rounded-md border bg-background p-2 shadow-lg"
        >
          <div className="text-[11px] font-semibold uppercase text-muted-foreground">Paper</div>
          <Segmented label="Paper style" options={PAPERS} value={paper} onChange={(value) => setBoardUi({ paper: value })} />
          <Check field="paperTint" label="Paper tint" hint="A warm off-white (light) or charcoal (dark) paper" />

          <div className="border-t pt-2 text-[11px] font-semibold uppercase text-muted-foreground">Grid</div>
          <Check field="grid" label="Snap to grid" hint="tldraw grid mode: moving and drawing snap to the grid size" />
          <label className="flex items-center justify-between gap-2 px-1 text-xs">
            Grid size (this board)
            <select
              value={gridSize}
              disabled={!editor}
              onChange={(event) => editor?.updateDocumentSettings({ gridSize: Number(event.target.value) })}
              className="h-7 rounded-md border bg-background px-1 text-xs"
            >
              {[...new Set([...GRID_SIZES, gridSize])]
                .sort((a, b) => a - b)
                .map((size) => (
                  <option key={size} value={size}>
                    {size} px
                  </option>
                ))}
            </select>
          </label>

          <div className="border-t pt-2 text-[11px] font-semibold uppercase text-muted-foreground">Measure</div>
          <Check field="rulers" label="Rulers" />
          <Check field="coordinates" label="Cursor coordinates" />
          <Check field="crosshair" label="Crosshair" />
          <Segmented
            label="Units"
            options={UNITS.map((unit) => ({ value: unit, label: unit }))}
            value={units}
            onChange={(value) => setBoardUi({ units: value })}
          />
        </div>
      ) : null}
    </div>
  );
});
