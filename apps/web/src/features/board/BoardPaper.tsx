import { useRef } from "react";
import { useEditor, useQuickReactor, useValue } from "tldraw";

import { useBoardUi, type PaperStyle } from "@/features/board/boardUiStore";

// Paper background, rendered as tldraw's `Background` (always mounted, unlike
// `Grid`, which only renders in grid mode). One pattern element painted with
// CSS gradients — no per-dot DOM. Panning only moves its background-position
// (the camera offset modulo one period), zooming changes the tile size. A quick
// reactor writes both straight to the element, so the camera never goes
// through React state. (Not a transformed/promoted layer: see board.css.)
//
// Spacing is a multiple of the board's gridSize, so with snap on the dots and
// lines are exactly where shapes snap. At low zoom the spacing steps up (x2 for
// dots/ruled, x5 for graph) so the pattern never turns into a grey wash.

const MIN_SCREEN_SPACING = { dots: 12, ruled: 14, graph: 7 } as const;
const BASE_SPACING = { dots: 20, ruled: 28, graph: 10 } as const;

const mod = (value: number, period: number) => ((value % period) + period) % period;

function spacingFor(style: Exclude<PaperStyle, "blank">, gridSize: number, zoom: number) {
  const k = Math.max(1, Math.ceil(BASE_SPACING[style] / gridSize));
  let minor = gridSize * k;
  const step = style === "graph" ? 5 : 2;
  while (minor * zoom < MIN_SCREEN_SPACING[style]) minor *= step;
  return minor * zoom;
}

export function BoardPaper() {
  const editor = useEditor();
  const paper = useBoardUi((state) => state.paper);
  const grid = useValue("board snap to grid", () => editor.getInstanceState().isGridMode, [editor]);
  // Snap on with blank paper still shows where things snap (faint dots).
  const style: PaperStyle = paper === "blank" && grid ? "dots" : paper;
  const patternRef = useRef<HTMLDivElement>(null);

  useQuickReactor(
    "board paper position",
    () => {
      const el = patternRef.current;
      if (!el || style === "blank") return;
      const { x, y, z } = editor.getCamera();
      const { gridSize } = editor.getDocumentSettings();
      const dpr = window.devicePixelRatio || 1;
      const snap = (value: number) => Math.round(value * dpr) / dpr; // crisp 1 px lines
      const minor = spacingFor(style, gridSize, z);
      // The graph's major lines (every 5 minor) set the period; minor lines
      // fade out instead of crowding when they get close.
      const period = style === "graph" ? minor * 5 : minor;
      const half = style === "dots" ? minor / 2 : 0; // dots sit mid-tile
      el.style.setProperty("--paper-minor", `${minor}px`);
      el.style.setProperty("--paper-period", `${period}px`);
      el.style.setProperty("--paper-dot", `${Math.min(1.6, Math.max(0.9, z))}px`);
      el.style.setProperty("--paper-minor-alpha", style === "graph" ? `${Math.min(1, (minor - 7) / 6)}` : "1");
      el.style.backgroundPosition = `${snap(mod(x * z - half, period))}px ${snap(mod(y * z - half, period))}px`;
    },
    [editor, style],
  );

  return (
    <div className="tl-background board-paper" data-paper={style}>
      {style === "blank" ? null : <div ref={patternRef} className="board-paper__pattern" />}
    </div>
  );
}
