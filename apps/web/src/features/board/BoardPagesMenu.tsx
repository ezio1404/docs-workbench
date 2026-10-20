import { Files } from "lucide-react";
import { memo, useState } from "react";
import { type Editor } from "tldraw";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { addPage, goToPage, PAGE_PRESETS, presetSize, usePages, type Orientation } from "@/features/board/pages";

// Header popover: add a page (a frame at a paper or device size) and jump
// between pages. The list subscribes only while the popover is open.

function PagesPanel({ editor }: { editor: Editor }) {
  const pages = usePages(editor);
  const [presetId, setPresetId] = useState("a4");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const preset = PAGE_PRESETS.find((item) => item.id === presetId) ?? PAGE_PRESETS[0];
  const size = presetSize(preset, orientation);

  return (
    <div className="space-y-2">
      <div className="text-[11px] font-semibold uppercase text-muted-foreground">Add page</div>
      <div className="flex gap-1">
        <select
          aria-label="Page size"
          value={presetId}
          onChange={(event) => setPresetId(event.target.value)}
          className="h-7 min-w-0 flex-1 rounded-md border bg-background px-1 text-xs"
        >
          {(["Paper", "Device"] as const).map((group) => (
            <optgroup key={group} label={group}>
              {PAGE_PRESETS.filter((item) => item.group === group).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <div role="radiogroup" aria-label="Orientation" className="flex gap-1">
          {(["portrait", "landscape"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={orientation === value}
              onClick={() => setOrientation(value)}
              className={`h-7 rounded-md border px-1.5 text-xs capitalize ${
                orientation === value ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted"
              }`}
            >
              {value}
            </button>
          ))}
        </div>
      </div>
      <button
        type="button"
        onClick={() => addPage(editor, preset, orientation)}
        className="h-7 w-full rounded-md border px-2 text-xs font-medium hover:bg-muted"
      >
        Add {preset.label} {orientation} ({size.w}×{size.h} px)
      </button>

      <div className="border-t pt-2 text-[11px] font-semibold uppercase text-muted-foreground">
        Pages ({pages.length})
      </div>
      {pages.length === 0 ? (
        <p className="px-1 text-xs text-muted-foreground">No pages yet. Every frame on the board is a page.</p>
      ) : (
        <ol aria-label="Pages" className="max-h-64 space-y-0.5 overflow-y-auto">
          {pages.map((page, i) => (
            <li key={page.id}>
              <button
                type="button"
                onClick={() => goToPage(editor, page.id)}
                className="flex w-full items-center gap-2 rounded px-1 py-1 text-left text-xs hover:bg-muted"
              >
                <span className="w-5 text-right tabular-nums text-muted-foreground">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate">{page.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {Math.round(page.w)}×{Math.round(page.h)}
                </span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export const BoardPagesMenu = memo(function BoardPagesMenu({ editor }: { editor: Editor | null }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={!editor}
          className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
          title="Add pages (paper and device sizes) and jump between them"
        >
          <Files className="h-3.5 w-3.5" />
          Pages
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-2" aria-label="Board pages">
        {editor ? <PagesPanel editor={editor} /> : null}
      </PopoverContent>
    </Popover>
  );
});
