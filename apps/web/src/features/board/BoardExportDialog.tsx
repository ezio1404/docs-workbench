import { Download } from "lucide-react";
import { memo, useEffect, useMemo, useState } from "react";
import { type Editor, type TLShapeId } from "tldraw";

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  buildExportHtml,
  downloadPageImages,
  downloadPdf,
  MANY_PAGES,
  planFramePages,
  planWholeBoard,
  printHtml,
  safeFileName,
  type ExportPage,
  type WholeBoardOptions,
} from "@/features/board/boardExport";
import { PAPER_PRESETS, presetSize, usePages, type Orientation } from "@/features/board/pages";

// Export dialog: frames as pages (each at its own size), or the whole board
// fitted to one sheet / tiled at 100% across sheets with page numbers. One
// plan feeds the preview, the PDF, the print fallback and the image downloads.

type Source = "pages" | "board";
const THUMBS = 24;

const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

function Radio<T extends string>({ label, options, value, onChange }: { label: string; options: { value: T; label: string; disabled?: boolean }[]; value: T; onChange: (value: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          disabled={option.disabled}
          onClick={() => onChange(option.value)}
          className={`h-7 flex-1 rounded-md border px-2 text-xs disabled:opacity-40 ${
            option.value === value ? "border-primary bg-primary/10 font-medium text-primary" : "hover:bg-muted"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function ExportPanel({ editor, boardName, onFlash, onDone }: { editor: Editor; boardName: string; onFlash: (message: string) => void; onDone: () => void }) {
  const frames = usePages(editor);
  const [source, setSource] = useState<Source>(frames.length ? "pages" : "board");
  const [excluded, setExcluded] = useState<Set<TLShapeId>>(() => new Set());
  const [paperId, setPaperId] = useState("a4");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [mode, setMode] = useState<WholeBoardOptions["mode"]>("tile");
  const [marginMm, setMarginMm] = useState(10);
  const [busy, setBusy] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<string[]>([]);

  const paper = presetSize(PAPER_PRESETS.find((item) => item.id === paperId) ?? PAPER_PRESETS[0], orientation);
  const board = useMemo(
    () => planWholeBoard(editor, { paperW: paper.w, paperH: paper.h, marginMm, mode }),
    [editor, paper.w, paper.h, marginMm, mode],
  );
  const pages: ExportPage[] = useMemo(
    () => (source === "pages" ? planFramePages(frames.filter((frame) => !excluded.has(frame.id)), editor) : board.pages),
    [board.pages, editor, excluded, frames, source],
  );

  // Preview: frame thumbnails, or the whole board once (the tile grid is drawn over it).
  const contentKey = board.content ? `${board.content.x},${board.content.y},${board.content.w},${board.content.h}` : "";
  useEffect(() => {
    let live = true;
    const targets = source === "pages" ? planFramePages(frames, editor) : board.content ? [{ ids: editor.getSortedChildIdsForParent(editor.getCurrentPageId()), bounds: board.content }] : [];
    void Promise.all(
      targets.slice(0, THUMBS).map(async (target) => {
        const result = await editor.getSvgString(target.ids, { bounds: target.bounds, padding: 0, background: false, darkMode: false });
        return result ? svgDataUrl(result.svg) : "";
      }),
    ).then((urls) => live && setThumbs(urls));
    return () => {
      live = false;
    };
    // Keyed on the content box, not the plan: paper/margin changes don't re-export the thumbnail.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contentKey, editor, frames, source]);

  const blocked = pages.length === 0 || (source === "board" && board.tooSmall);
  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label);
    try {
      await action();
    } catch (error) {
      onFlash((error as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const html = () => buildExportHtml(editor, boardName, pages);
  const imagePages = (): ExportPage[] =>
    source === "pages" || !board.content
      ? pages
      : [{ name: "board", pageW: 0, pageH: 0, bounds: board.content, ids: editor.getSortedChildIdsForParent(editor.getCurrentPageId()), scale: 1, x: 0, y: 0 }];

  const pdf = () =>
    run("Preparing PDF…", async () => {
      const doc = await html();
      if (await downloadPdf(doc, `${safeFileName(boardName)}.pdf`)) {
        onFlash(`Exported ${pages.length} page${pages.length === 1 ? "" : "s"} to PDF`);
        onDone();
      } else {
        onFlash("This server can't make PDFs (no Chromium); use “Save as PDF” in the print dialog");
        printHtml(doc);
      }
    });

  return (
    <div className="grid gap-3">
      <Radio
        label="Export"
        value={source}
        onChange={setSource}
        options={[
          { value: "pages", label: `Pages (${frames.length})`, disabled: frames.length === 0 },
          { value: "board", label: "Whole board" },
        ]}
      />

      {source === "pages" ? (
        <ul aria-label="Pages to export" className="grid max-h-72 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
          {frames.map((frame, i) => (
            <li key={frame.id}>
              <label className="block cursor-pointer rounded-md border p-1 text-[11px] hover:bg-muted">
                <div className="flex h-24 items-center justify-center bg-white">
                  {thumbs[i] ? <img src={thumbs[i]} alt="" className="max-h-full max-w-full border" /> : null}
                </div>
                <span className="mt-1 flex items-center gap-1">
                  <input
                    type="checkbox"
                    checked={!excluded.has(frame.id)}
                    onChange={(event) =>
                      setExcluded((current) => {
                        const next = new Set(current);
                        if (event.target.checked) next.delete(frame.id);
                        else next.add(frame.id);
                        return next;
                      })
                    }
                  />
                  <span className="truncate" title={frame.name}>
                    {i + 1}. {frame.name}
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="grid gap-1">
              Paper
              <select value={paperId} onChange={(event) => setPaperId(event.target.value)} className="h-7 rounded-md border bg-background px-1">
                {PAPER_PRESETS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1">
              Margin (mm)
              <input
                type="number"
                min={0}
                max={30}
                value={marginMm}
                onChange={(event) => setMarginMm(Math.min(30, Math.max(0, Number(event.target.value) || 0)))}
                className="h-7 rounded-md border bg-background px-2"
              />
            </label>
            <Radio label="Orientation" value={orientation} onChange={setOrientation} options={[{ value: "portrait", label: "Portrait" }, { value: "landscape", label: "Landscape" }]} />
            <Radio label="Layout" value={mode} onChange={setMode} options={[{ value: "tile", label: "Tile at 100%" }, { value: "fit", label: "Fit to one page" }]} />
          </div>
          {board.content ? (
            <div className="relative mx-auto w-full max-w-md bg-white" style={{ aspectRatio: `${board.content.w} / ${board.content.h}`, maxHeight: "18rem" }}>
              {thumbs[0] ? <img src={thumbs[0]} alt="Board preview" className="absolute inset-0 h-full w-full border" /> : null}
              {mode === "tile" ? (
                <svg aria-hidden="true" className="absolute inset-0 h-full w-full" viewBox={`${board.content.x} ${board.content.y} ${board.content.w} ${board.content.h}`} preserveAspectRatio="none">
                  {board.pages.map((page) => (
                    <rect key={page.name} x={page.bounds.x} y={page.bounds.y} width={page.bounds.w} height={page.bounds.h} fill="rgba(59,130,246,0.06)" stroke="rgb(59,130,246)" strokeWidth={Math.max(board.content!.w, board.content!.h) / 400} />
                  ))}
                </svg>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">The board is empty.</p>
          )}
        </>
      )}

      <p role="status" className="text-xs text-muted-foreground">
        {pages.length} page{pages.length === 1 ? "" : "s"}
        {source === "board" && mode === "tile" && board.cols ? ` (grid ${board.cols} × ${board.rows}, blank sheets skipped)` : ""}
        {source === "board" && mode === "fit" && board.content ? ` at ${Math.round(board.scale * 100)}%` : ""}
      </p>
      {source === "board" && board.tooSmall ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          Too small to read on one sheet (text would be under 6 pt at {Math.round(board.scale * 100)}%). Use “Tile at 100%”, a larger paper, or pages.
        </p>
      ) : null}
      {pages.length > MANY_PAGES ? (
        <p role="alert" className="text-xs font-medium text-amber-600">
          That's {pages.length} sheets of paper. Consider a larger paper size, “Fit to one page”, or frames as pages.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={blocked || busy !== null}
          onClick={() => void pdf()}
          className="inline-flex h-8 items-center gap-1 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" />
          Download PDF
        </button>
        <button
          type="button"
          disabled={blocked || busy !== null}
          onClick={() => void run("Preparing…", async () => printHtml(await html()))}
          className="h-8 rounded-md border px-3 text-xs font-medium hover:bg-muted disabled:opacity-40"
        >
          Print…
        </button>
        {(["svg", "png"] as const).map((format) => (
          <button
            key={format}
            type="button"
            disabled={pages.length === 0 || busy !== null}
            onClick={() => void run("Exporting images…", () => downloadPageImages(editor, boardName, imagePages(), format))}
            title={source === "pages" ? `One ${format.toUpperCase()} per page` : `The whole board as one ${format.toUpperCase()}`}
            className="h-8 rounded-md border px-3 text-xs font-medium uppercase hover:bg-muted disabled:opacity-40"
          >
            {format}
          </button>
        ))}
        {busy ? <span className="text-xs text-muted-foreground" aria-live="polite">{busy}</span> : null}
      </div>
    </div>
  );
}

export const BoardExportDialog = memo(function BoardExportDialog({
  editor,
  boardName,
  onFlash,
}: {
  editor: Editor | null;
  boardName: string;
  onFlash: (message: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <button
        type="button"
        disabled={!editor}
        onClick={() => setOpen(true)}
        className="inline-flex h-7 items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted disabled:opacity-40"
        title="Export pages to PDF, print, SVG or PNG"
      >
        <Download className="h-3.5 w-3.5" />
        Export
      </button>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Export “{boardName}”</DialogTitle>
          <DialogDescription>Vector PDF, one sheet per page. Frames are pages; without frames the board is tiled.</DialogDescription>
        </DialogHeader>
        {editor && open ? <ExportPanel editor={editor} boardName={boardName} onFlash={onFlash} onDone={() => setOpen(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
});
