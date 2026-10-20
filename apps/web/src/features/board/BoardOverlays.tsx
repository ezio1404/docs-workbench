import { useEffect, useRef } from "react";
import { useEditor, useQuickReactor, type Editor } from "tldraw";

import { useBoardUi, type RulerUnit } from "@/features/board/boardUiStore";

// In-front-of-the-canvas overlays: rulers, cursor coordinates and a crosshair,
// each an independent toggle. None of them re-render on camera or cursor
// moves: quick reactors write straight to a <canvas> / the DOM (rulers redraw
// at most once per animation frame). All are pointer-events: none.

const RULER = 20; // px, band thickness
const PX_PER_UNIT: Record<RulerUnit, number> = { px: 1, mm: 96 / 25.4, in: 96 }; // CSS px at 96 dpi
const NICE = [1, 2, 5];

/** Smallest 1/2/5 x 10^k step (in units) whose on-screen size is >= minPx. */
function niceStep(pxPerUnitOnScreen: number, minPx: number, multipleOf?: number) {
  for (let exp = -3; exp <= 7; exp++) {
    for (const base of NICE) {
      const step = base * 10 ** exp;
      if (step * pxPerUnitOnScreen < minPx) continue;
      if (multipleOf && Math.abs(step / multipleOf - Math.round(step / multipleOf)) > 1e-6) continue;
      return step;
    }
  }
  return 10 ** 7;
}

const isMultiple = (value: number, step: number) => Math.abs(value / step - Math.round(value / step)) < 1e-6;

function formatUnit(value: number, step: number) {
  const decimals = step >= 1 ? 0 : Math.min(3, Math.ceil(-Math.log10(step)));
  return (Math.abs(value) < step / 2 ? 0 : value).toFixed(decimals);
}

type RulerColors = { band: string; tick: string; text: string; accent: string; edge: string };

function readColors(editor: Editor): RulerColors {
  const style = getComputedStyle(editor.getContainer());
  const token = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  return {
    band: token("--tl-color-panel", "#fafafa"),
    tick: token("--tl-color-text-3", "#888"),
    text: token("--tl-color-text-1", "#333"),
    accent: token("--tl-color-selected", "#3b82f6"),
    edge: token("--tl-color-muted-1", "rgba(0,0,0,0.1)"),
  };
}

function BoardRulers({ units }: { units: RulerUnit }) {
  const editor = useEditor();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frame = useRef(0);
  const state = useRef({ x: 0, y: 0, z: 1, w: 0, h: 0, cx: -1, cy: -1, mode: "" });
  // Theme tokens are read from CSS once per color mode, not per frame (in the
  // frame callback, after React has applied the new theme class).
  const colors = useRef<{ mode: string; value: RulerColors } | null>(null);

  const draw = () => {
    frame.current = 0;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const { x, y, z, w, h, cx, cy, mode } = state.current;
    if (!canvas || !ctx || w === 0) return;
    if (colors.current?.mode !== mode) colors.current = { mode, value: readColors(editor) };
    const palette = colors.current.value;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = palette.band;
    ctx.fillRect(0, 0, w, RULER);
    ctx.fillRect(0, 0, RULER, h);
    ctx.fillStyle = palette.edge;
    ctx.fillRect(RULER, RULER - 1, w - RULER, 1);
    ctx.fillRect(RULER - 1, RULER, 1, h - RULER);

    const ppu = PX_PER_UNIT[units];
    const scale = z * ppu; // screen px per unit
    const minor = niceStep(scale, 6);
    const major = niceStep(scale, 64, minor);
    const toScreenX = (u: number) => (u * ppu + x) * z;
    const toScreenY = (u: number) => (u * ppu + y) * z;
    ctx.font = "9px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
    ctx.textBaseline = "top";

    const ticks = (from: number, to: number, toScreen: (u: number) => number, horizontal: boolean) => {
      const start = Math.floor(from / minor) * minor;
      ctx.beginPath();
      for (let u = start; u <= to; u += minor) {
        const s = Math.round(toScreen(u)) + 0.5;
        if (s < RULER) continue;
        const isMajor = isMultiple(u, major);
        const len = isMajor ? RULER - 4 : isMultiple(u, minor * 5) ? 7 : 4;
        if (horizontal) {
          ctx.moveTo(s, RULER);
          ctx.lineTo(s, RULER - len);
        } else {
          ctx.moveTo(RULER, s);
          ctx.lineTo(RULER - len, s);
        }
        if (isMajor) {
          ctx.fillStyle = palette.text;
          if (horizontal) {
            ctx.fillText(formatUnit(u, major), s + 3, 2);
          } else {
            ctx.save();
            ctx.translate(2, s - 3);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(formatUnit(u, major), 0, 0);
            ctx.restore();
          }
        }
      }
      ctx.strokeStyle = palette.tick;
      ctx.lineWidth = 1;
      ctx.stroke();
    };
    ticks((RULER / z - x) / ppu, (w / z - x) / ppu, toScreenX, true);
    ticks((RULER / z - y) / ppu, (h / z - y) / ppu, toScreenY, false);

    // Cursor position marks.
    ctx.fillStyle = palette.accent;
    if (cx > RULER) ctx.fillRect(Math.round(cx), 0, 1, RULER);
    if (cy > RULER) ctx.fillRect(0, Math.round(cy), RULER, 1);
    // Corner: the unit.
    ctx.fillStyle = palette.band;
    ctx.fillRect(0, 0, RULER, RULER);
    ctx.fillStyle = palette.text;
    ctx.fillText(units, 3, 6);
  };

  useQuickReactor(
    "board rulers",
    () => {
      const { x, y, z } = editor.getCamera();
      const { w, h } = editor.getViewportScreenBounds();
      const hovering = editor.getInstanceState().isHoveringCanvas;
      const point = editor.inputs.getCurrentScreenPoint();
      const mode = editor.getColorMode();
      state.current = { x, y, z, w, h, cx: hovering ? point.x : -1, cy: hovering ? point.y : -1, mode };
      if (!frame.current) frame.current = requestAnimationFrame(draw);
    },
    [editor, units],
  );
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      frame.current = 0; // a remount (StrictMode) must be able to schedule again
    },
    [],
  );

  return <canvas ref={canvasRef} className="board-rulers" aria-hidden="true" />;
}

function BoardCoordinates({ units }: { units: RulerUnit }) {
  const editor = useEditor();
  const ref = useRef<HTMLDivElement>(null);
  useQuickReactor(
    "board cursor coordinates",
    () => {
      const el = ref.current;
      if (!el) return;
      const { x, y } = editor.inputs.getCurrentPagePoint();
      const ppu = PX_PER_UNIT[units];
      const digits = units === "px" ? 0 : units === "mm" ? 1 : 2;
      el.textContent = `x ${(x / ppu).toFixed(digits)}  y ${(y / ppu).toFixed(digits)} ${units}`;
    },
    [editor, units],
  );
  return <div ref={ref} className="board-coordinates" aria-live="off" />;
}

function BoardCrosshair() {
  const editor = useEditor();
  const vRef = useRef<HTMLDivElement>(null);
  const hRef = useRef<HTMLDivElement>(null);
  useQuickReactor(
    "board crosshair",
    () => {
      const v = vRef.current;
      const hz = hRef.current;
      if (!v || !hz) return;
      const { x, y } = editor.inputs.getCurrentScreenPoint();
      const show = editor.getInstanceState().isHoveringCanvas !== false;
      v.style.display = hz.style.display = show ? "" : "none";
      v.style.transform = `translate3d(${Math.round(x)}px, 0, 0)`;
      hz.style.transform = `translate3d(0, ${Math.round(y)}px, 0)`;
    },
    [editor],
  );
  return (
    <>
      <div ref={vRef} className="board-crosshair" data-axis="x" />
      <div ref={hRef} className="board-crosshair" data-axis="y" />
    </>
  );
}

/** tldraw `InFrontOfTheCanvas`: re-renders only when a toggle changes. */
export function BoardOverlays() {
  const rulers = useBoardUi((state) => state.rulers);
  const coordinates = useBoardUi((state) => state.coordinates);
  const crosshair = useBoardUi((state) => state.crosshair);
  const units = useBoardUi((state) => state.units);
  if (!rulers && !coordinates && !crosshair) return null;
  return (
    <div className="board-overlay">
      {crosshair ? <BoardCrosshair /> : null}
      {rulers ? <BoardRulers units={units} /> : null}
      {coordinates ? <BoardCoordinates units={units} /> : null}
    </div>
  );
}
