import { useEffect, useId, useMemo, useState } from "react";
import { DefaultColorStyle, DefaultSizeStyle, useEditor, useStylePanelContext, useValue } from "tldraw";

import {
  pushRecentColor,
  setBoardUi,
  setPenWidth,
  toggleFavorite,
  useBoardUi,
  type RecentColor,
} from "@/features/board/boardUiStore";
import { deriveInkPair, normalizeHex, withAlpha } from "@/features/board/color";
import {
  INK_WIDTH_RANGE,
  INK_WIDTH_TYPES,
  SIZE_WIDTH,
  inkHex,
  readInk,
  selectedInkShapes,
  updateInk,
} from "@/features/board/ink";
import {
  PALETTE_ORDER,
  isPaletteName,
  nearestPaletteName,
  paletteLabel,
  paletteSolid,
  type PaletteName,
} from "@/features/board/palette";

// iPhone-Notes-style color and pen picker, the top section of the style panel:
// favorite swatches + "more" (all 24 named colors, recents, a custom color with
// hex input and opacity) + a continuous pen-size slider with a live preview.
// Like tldraw's own controls it applies to the selection *and* the next shapes.
// Named colors go through tldraw's color style; custom colors and widths are
// meta.ink (see ink.ts), with the nearest named color kept as the fallback.
// Native buttons and range inputs give keyboard operation and ARIA slider
// semantics; the panel wrapper keeps pointer events off the canvas.

// Pen-size slider position (0-100) <-> width, logarithmic so thin pens get
// most of the travel.
const RATIO = INK_WIDTH_RANGE.max / INK_WIDTH_RANGE.min;
const widthToPos = (width: number) => Math.round((100 * Math.log(width / INK_WIDTH_RANGE.min)) / Math.log(RATIO));
const posToWidth = (pos: number) => Math.round(INK_WIDTH_RANGE.min * RATIO ** (pos / 100) * 10) / 10;

type Selection = {
  count: number;
  light: string | null;
  dark: string | null;
  alpha: number;
  named: string | null;
  width: number | null; // explicit ink width on the first stroke shape
  sizeWidth: number | null; // width implied by its S/M/L/XL size
};

// Selection summary as one string, so moving or resizing a selected shape
// doesn't re-render the picker (only an ink/color/size change does).
function selectionKey(editor: ReturnType<typeof useEditor>): string {
  const shapes = selectedInkShapes(editor);
  if (shapes.length === 0) return "";
  const first = shapes[0];
  const ink = readInk(first);
  const stroke = shapes.find((shape) => INK_WIDTH_TYPES.has(shape.type));
  const size = stroke ? (stroke.props as { size?: string }).size : undefined;
  const summary: Selection = {
    count: shapes.length,
    light: ink?.light ?? null,
    dark: ink?.dark ?? null,
    alpha: ink?.alpha ?? 1,
    named: ink?.light || ink?.dark ? null : ((first.props as { color?: string }).color ?? null),
    width: stroke ? (readInk(stroke)?.width ?? null) : null,
    sizeWidth: size ? (SIZE_WIDTH[size] ?? null) : null,
  };
  return JSON.stringify(summary);
}

function Swatch({
  color,
  label,
  pressed,
  onPick,
}: {
  color: string;
  label: string;
  pressed: boolean;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      className="board-ink__swatch"
      aria-label={label}
      aria-pressed={pressed}
      title={label}
      onClick={onPick}
    >
      <span style={{ background: color }} />
    </button>
  );
}

export function InkPicker() {
  const editor = useEditor();
  const { styles, onValueChange } = useStylePanelContext();
  const mode = useValue("color mode", () => editor.getColorMode(), [editor]);
  const selectionJson = useValue("board ink selection", () => selectionKey(editor), [editor]);
  const selection = useMemo(() => (selectionJson ? (JSON.parse(selectionJson) as Selection) : null), [selectionJson]);
  const customInk = useBoardUi((state) => state.customInk);
  const penWidth = useBoardUi((state) => state.penWidth);
  const favorites = useBoardUi((state) => state.favorites);
  const recents = useBoardUi((state) => state.recents);
  const [more, setMore] = useState(false);
  const moreId = useId();

  // What the controls show: the selection when there is one, else the pen.
  const sharedColor = styles.get(DefaultColorStyle);
  const sharedSize = styles.get(DefaultSizeStyle);
  const custom = selection
    ? selection.light || selection.dark
      ? { light: selection.light ?? undefined, dark: selection.dark ?? undefined, alpha: selection.alpha }
      : null
    : customInk;
  const activeNamed = custom
    ? null
    : selection
      ? selection.named
      : sharedColor?.type === "shared"
        ? sharedColor.value
        : null;
  const customHex = custom ? (inkHex(custom, mode) ?? null) : null;
  const shownHex = customHex ?? (isPaletteName(activeNamed) ? paletteSolid(activeNamed, mode) : "#000000");
  const alpha = custom?.alpha ?? 1;
  const sizeWidth = selection?.sizeWidth ?? (sharedSize?.type === "shared" ? SIZE_WIDTH[sharedSize.value] : SIZE_WIDTH.m);
  const explicitWidth = selection ? selection.width : penWidth;
  const width = explicitWidth ?? sizeWidth ?? SIZE_WIDTH.m;

  const [hexDraft, setHexDraft] = useState(shownHex);
  useEffect(() => setHexDraft(shownHex), [shownHex]);
  const hexValid = normalizeHex(hexDraft) !== null;

  const mark = () => editor.markHistoryStoppingPoint("board ink");

  const pickNamed = (name: PaletteName) => {
    mark();
    onValueChange(DefaultColorStyle, name);
    // Drop custom colors from the selection (keep any custom width).
    updateInk(editor, selectedInkShapes(editor), (ink) => (ink ? { width: ink.width } : null));
    setBoardUi({ customInk: null });
    pushRecentColor(name);
  };

  const applyCustom = (hex: string, nextAlpha: number, commit: boolean) => {
    const pair = deriveInkPair(hex, mode);
    onValueChange(DefaultColorStyle, nearestPaletteName(pair.light, "light"));
    updateInk(editor, selectedInkShapes(editor), (ink) => ({ ...ink, ...pair, alpha: nextAlpha }));
    setBoardUi({ customInk: { ...pair, alpha: nextAlpha } });
    if (commit) pushRecentColor(pair);
  };

  const pickRecent = (item: RecentColor) => {
    if (typeof item === "string") {
      pickNamed(item);
      return;
    }
    mark();
    applyCustom(item[mode], alpha, true);
  };

  const commitHex = () => {
    const hex = normalizeHex(hexDraft);
    if (!hex) {
      setHexDraft(shownHex);
      return;
    }
    if (hex === customHex) return;
    mark();
    applyCustom(hex, alpha, true);
  };

  const applyWidth = (next: number | null) => {
    setPenWidth(next);
    updateInk(
      editor,
      selectedInkShapes(editor).filter((shape) => INK_WIDTH_TYPES.has(shape.type)),
      (ink) => ({ ...ink, width: next ?? undefined }),
    );
  };

  const recentColor = (item: RecentColor) => (typeof item === "string" ? paletteSolid(item, mode) : item[mode]);
  const recentLabel = (item: RecentColor) => (typeof item === "string" ? paletteLabel(item) : `Custom ${item[mode]}`);
  const isRecentActive = (item: RecentColor) =>
    typeof item === "string" ? item === activeNamed : !!custom && item.light === custom.light && item.dark === custom.dark;
  const favoriteNamed = isPaletteName(activeNamed) ? activeNamed : null;
  const previewColor = withAlpha(shownHex, alpha);

  return (
    <section className="board-ink" aria-label="Color and pen">
      <div className="board-ink__row" role="group" aria-label="Favorite colors">
        {favorites.map((name) => (
          <Swatch
            key={name}
            color={paletteSolid(name, mode)}
            label={paletteLabel(name)}
            pressed={name === activeNamed}
            onPick={() => pickNamed(name)}
          />
        ))}
        {customHex ? (
          <Swatch color={previewColor} label={`Custom ${customHex}`} pressed onPick={() => setMore(true)} />
        ) : null}
        <button
          type="button"
          className="board-ink__more"
          aria-expanded={more}
          aria-controls={moreId}
          aria-label={more ? "Fewer colors" : "More colors"}
          title={more ? "Fewer colors" : "More colors, recent and custom"}
          onClick={() => setMore((value) => !value)}
        >
          {more ? "▴" : "▾"}
        </button>
      </div>

      {more ? (
        <div id={moreId} className="board-ink" style={{ padding: 0 }}>
          <div className="board-ink__label">All colors</div>
          <div className="board-ink__grid" role="group" aria-label="All colors">
            {PALETTE_ORDER.map((name) => (
              <Swatch
                key={name}
                color={paletteSolid(name, mode)}
                label={paletteLabel(name)}
                pressed={name === activeNamed}
                onPick={() => pickNamed(name)}
              />
            ))}
          </div>
          <div className="board-ink__row">
            <button
              type="button"
              className="board-ink__chip"
              aria-pressed={favoriteNamed ? favorites.includes(favoriteNamed) : false}
              disabled={!favoriteNamed}
              onClick={() => favoriteNamed && toggleFavorite(favoriteNamed)}
              title="Pin the current named color to the swatch row"
            >
              {favoriteNamed && favorites.includes(favoriteNamed) ? "★ Favorite" : "☆ Add to favorites"}
            </button>
          </div>

          {recents.length > 0 ? (
            <>
              <div className="board-ink__label">Recent</div>
              <div className="board-ink__row" role="group" aria-label="Recent colors">
                {recents.map((item) => (
                  <Swatch
                    key={typeof item === "string" ? item : `${item.light}|${item.dark}`}
                    color={recentColor(item)}
                    label={recentLabel(item)}
                    pressed={isRecentActive(item)}
                    onPick={() => pickRecent(item)}
                  />
                ))}
              </div>
            </>
          ) : null}

          <div className="board-ink__label">Custom</div>
          <div className="board-ink__row">
            <input
              type="color"
              className="board-ink__native"
              aria-label="Pick a custom color"
              value={shownHex}
              onFocus={mark}
              onInput={(event) => applyCustom(event.currentTarget.value, alpha, false)}
              onChange={(event) => pushRecentColor(deriveInkPair(event.currentTarget.value, mode))}
            />
            <input
              className="board-ink__hex"
              aria-label="Hex color"
              aria-invalid={!hexValid}
              spellCheck={false}
              maxLength={7}
              value={hexDraft}
              onChange={(event) => setHexDraft(event.target.value)}
              onBlur={commitHex}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitHex();
                if (event.key === "Escape") setHexDraft(shownHex);
              }}
            />
          </div>
          <div className="board-ink__row">
            <label className="board-ink__label" htmlFor={`${moreId}-alpha`}>
              Opacity
            </label>
            <input
              id={`${moreId}-alpha`}
              type="range"
              className="board-ink__slider"
              min={5}
              max={100}
              step={1}
              value={Math.round(alpha * 100)}
              aria-valuetext={`${Math.round(alpha * 100)}%`}
              disabled={!customHex}
              title={customHex ? "Ink opacity" : "Pick a custom color to set its opacity"}
              onPointerDown={mark}
              onKeyDown={(event) => event.key.startsWith("Arrow") && !event.repeat && mark()}
              onChange={(event) => customHex && applyCustom(customHex, Number(event.target.value) / 100, false)}
            />
          </div>
        </div>
      ) : null}

      <div className="board-ink__label">Pen size</div>
      <div className="board-ink__row" style={{ flexWrap: "nowrap" }}>
        <span className="board-ink__preview" aria-hidden="true">
          <span style={{ width: width, height: width, background: previewColor, minWidth: 1, minHeight: 1 }} />
        </span>
        <input
          type="range"
          className="board-ink__slider"
          aria-label="Pen size"
          min={0}
          max={100}
          step={1}
          value={widthToPos(width)}
          aria-valuetext={`${width} px${explicitWidth === null ? " (from size)" : ""}`}
          onPointerDown={mark}
          onKeyDown={(event) => event.key.startsWith("Arrow") && !event.repeat && mark()}
          onChange={(event) => applyWidth(posToWidth(Number(event.target.value)))}
        />
        <button
          type="button"
          className="board-ink__chip"
          aria-pressed={explicitWidth === null}
          title="Auto: stroke width follows the S / M / L / XL size"
          onClick={() => {
            mark();
            applyWidth(null);
          }}
        >
          Auto
        </button>
      </div>
    </section>
  );
}
